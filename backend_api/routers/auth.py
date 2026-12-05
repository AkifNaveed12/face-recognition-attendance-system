import secrets
from zoneinfo import available_timezones

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, EmailStr, Field, field_validator
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..db import Department, Organization, User, get_db, now_utc
from ..security import current_user, hash_password, rate_limit, user_token, verify_password
from ..serialize import org_out, user_out

router = APIRouter(prefix="/auth", tags=["auth"])

Password = Field(min_length=8, max_length=128)
_TIMEZONES = available_timezones()


def new_join_code() -> str:
    return secrets.token_hex(4).upper()


def _email_taken(db: Session, email: str) -> bool:
    return db.scalar(select(User.id).where(func.lower(User.email) == email.lower())) is not None


def _session(db: Session, user: User) -> dict:
    org = db.get(Organization, user.org_id)
    dept = db.get(Department, user.department_id) if user.department_id else None
    return {
        "token": user_token(user),
        "user": user_out(user, {dept.id: dept.name} if dept else None),
        "org": org_out(org, admin=user.is_admin),
    }


class SignupIn(BaseModel):
    org_name: str = Field(min_length=2, max_length=120)
    sector: str = Field(pattern="^(office|school)$")
    timezone: str = "UTC"
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Password

    @field_validator("timezone")
    @classmethod
    def known_tz(cls, v: str) -> str:
        return v if v in _TIMEZONES else "UTC"


@router.post("/signup")
def signup(body: SignupIn, request: Request, db: Session = Depends(get_db)):
    rate_limit(request, limit=5)
    if _email_taken(db, body.email):
        raise HTTPException(409, "An account with this email already exists")
    org = Organization(name=body.org_name.strip(), sector=body.sector, timezone=body.timezone, join_code=new_join_code())
    db.add(org)
    db.flush()
    owner = User(org_id=org.id, email=body.email.lower(), name=body.name.strip(), role="owner",
                 status="active", password_hash=hash_password(body.password), last_login_at=now_utc())
    db.add(owner)
    db.commit()
    return _session(db, owner)


@router.get("/join/{code}")
def join_info(code: str, request: Request, db: Session = Depends(get_db)):
    rate_limit(request, limit=20)
    org = db.scalar(select(Organization).where(Organization.join_code == code.strip().upper()))
    if not org:
        raise HTTPException(404, "That invite code doesn't match any workspace")
    depts = db.scalars(select(Department).where(Department.org_id == org.id).order_by(Department.name))
    return {"org_name": org.name, "sector": org.sector, "departments": [{"id": d.id, "name": d.name} for d in depts]}


class JoinIn(BaseModel):
    join_code: str
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Password
    member_code: str | None = Field(default=None, max_length=40)
    department_id: int | None = None


@router.post("/join")
def join(body: JoinIn, request: Request, db: Session = Depends(get_db)):
    rate_limit(request, limit=5)
    org = db.scalar(select(Organization).where(Organization.join_code == body.join_code.strip().upper()))
    if not org:
        raise HTTPException(404, "That invite code doesn't match any workspace")
    if _email_taken(db, body.email):
        raise HTTPException(409, "An account with this email already exists")
    dept_id = body.department_id
    if dept_id and not db.scalar(select(Department.id).where(Department.id == dept_id, Department.org_id == org.id)):
        dept_id = None
    user = User(org_id=org.id, email=body.email.lower(), name=body.name.strip(), member_code=body.member_code or None,
                department_id=dept_id, role="member", status="pending", password_hash=hash_password(body.password),
                last_login_at=now_utc())
    db.add(user)
    db.commit()
    return _session(db, user)


class LoginIn(BaseModel):
    email: str
    password: str


@router.post("/login")
def login(body: LoginIn, request: Request, db: Session = Depends(get_db)):
    rate_limit(request, limit=10)
    user = db.scalar(select(User).where(func.lower(User.email) == body.email.strip().lower()))
    if not user or not verify_password(body.password, user.password_hash):
        raise HTTPException(401, "Email or password is incorrect")
    if user.status == "disabled":
        raise HTTPException(403, "This account has been disabled by an admin")
    user.last_login_at = now_utc()
    db.commit()
    return _session(db, user)


@router.get("/me")
def me(user: User = Depends(current_user), db: Session = Depends(get_db)):
    s = _session(db, user)
    s.pop("token")
    return s


class ProfileIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)


@router.patch("/me")
def update_me(body: ProfileIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    user.name = body.name.strip()
    db.commit()
    return me(user, db)


class PasswordIn(BaseModel):
    current_password: str
    new_password: str = Password


@router.post("/password")
def change_password(body: PasswordIn, request: Request, user: User = Depends(current_user), db: Session = Depends(get_db)):
    rate_limit(request, limit=5)
    if not verify_password(body.current_password, user.password_hash):
        raise HTTPException(400, "Current password is incorrect")
    user.password_hash = hash_password(body.new_password)
    db.commit()
    return {"ok": True}
