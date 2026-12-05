from datetime import timedelta

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from .. import face
from ..db import Attendance, Department, Organization, User, get_db, now_utc
from ..logic import day_status, joined_on, member_calendar, org_now
from ..security import admin_user, hash_password
from ..serialize import user_out
from .kiosk import invalidate_faces

router = APIRouter(prefix="/members", tags=["members"])
MAX_UPLOAD = 6 * 1024 * 1024


def _dept_names(db: Session, org_id: int) -> dict[int, str]:
    return dict(db.execute(select(Department.id, Department.name).where(Department.org_id == org_id)).all())


def _member(db: Session, admin: User, member_id: int) -> User:
    m = db.get(User, member_id)
    if not m or m.org_id != admin.org_id:
        raise HTTPException(404, "Person not found")
    return m


def _check_dept(db: Session, org_id: int, dept_id: int | None) -> None:
    if dept_id and not db.scalar(select(Department.id).where(Department.id == dept_id, Department.org_id == org_id)):
        raise HTTPException(422, "Unknown department")


@router.get("")
def list_members(q: str = "", department_id: int | None = None, status: str | None = None,
                 admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    # shortcut: returns the whole org (client paginates); add server paging past ~5k people
    org = db.get(Organization, admin.org_id)
    query = select(User).where(User.org_id == org.id)
    if q:
        like = f"%{q.lower()}%"
        query = query.where(or_(func.lower(User.name).like(like), func.lower(User.email).like(like),
                                func.lower(User.member_code).like(like)))
    if department_id:
        query = query.where(User.department_id == department_id)
    if status:
        query = query.where(User.status == status)
    people = list(db.scalars(query.order_by(User.name)))

    # 30-day attendance rate per person, from one query
    now = org_now(org)
    start = now.date() - timedelta(days=29)
    recs: dict[int, dict] = {}
    for r in db.scalars(select(Attendance).where(Attendance.org_id == org.id, Attendance.day >= start)):
        recs.setdefault(r.user_id, {})[r.day] = r
    depts = _dept_names(db, org.id)
    out = []
    for p in people:
        row = user_out(p, depts)
        if p.role == "member" and p.status == "active":
            mine, joined = recs.get(p.id, {}), joined_on(org, p)
            statuses = [day_status(org, start + timedelta(days=i), mine.get(start + timedelta(days=i)), joined, now)
                        for i in range(30)]
            counted = [s for s in statuses if s in ("present", "late", "absent")]
            row["rate_30d"] = round(100 * sum(s != "absent" for s in counted) / len(counted), 1) if counted else None
            row["today"] = statuses[-1]
        out.append(row)
    return out


class MemberIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    member_code: str | None = Field(default=None, max_length=40)
    department_id: int | None = None
    role: str = Field(default="member", pattern="^(admin|member)$")


@router.post("")
def create_member(body: MemberIn, admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    if db.scalar(select(User.id).where(func.lower(User.email) == body.email.lower())):
        raise HTTPException(409, "An account with this email already exists")
    _check_dept(db, admin.org_id, body.department_id)
    m = User(org_id=admin.org_id, email=body.email.lower(), name=body.name.strip(), member_code=body.member_code or None,
             department_id=body.department_id, role=body.role, status="active", password_hash=hash_password(body.password))
    db.add(m)
    db.commit()
    return user_out(m, _dept_names(db, admin.org_id))


@router.get("/{member_id}")
def get_member(member_id: int, admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    return user_out(_member(db, admin, member_id), _dept_names(db, admin.org_id))


class MemberPatch(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    email: EmailStr | None = None
    member_code: str | None = Field(default=None, max_length=40)
    department_id: int | None = None
    clear_department: bool = False
    role: str | None = Field(default=None, pattern="^(admin|member)$")
    status: str | None = Field(default=None, pattern="^(active|disabled)$")
    password: str | None = Field(default=None, min_length=8, max_length=128)


@router.patch("/{member_id}")
def update_member(member_id: int, body: MemberPatch, admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    m = _member(db, admin, member_id)
    if m.role == "owner" and (admin.role != "owner" or body.role or body.status):
        raise HTTPException(403, "The workspace owner's role and status can't be changed")
    if m.id == admin.id and (body.role or body.status):
        raise HTTPException(403, "You can't change your own role or status")
    if body.email and body.email.lower() != m.email:
        if db.scalar(select(User.id).where(func.lower(User.email) == body.email.lower())):
            raise HTTPException(409, "An account with this email already exists")
        m.email = body.email.lower()
    if body.department_id is not None:
        _check_dept(db, admin.org_id, body.department_id)
        m.department_id = body.department_id
    if body.clear_department:
        m.department_id = None
    for k in ("name", "member_code", "role", "status"):
        v = getattr(body, k)
        if v is not None:
            setattr(m, k, v.strip() if isinstance(v, str) else v)
    if body.password:
        m.password_hash = hash_password(body.password)
    db.commit()
    invalidate_faces(m.org_id)  # status changes affect who the kiosk can match
    return user_out(m, _dept_names(db, admin.org_id))


@router.post("/{member_id}/approve")
def approve(member_id: int, admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    m = _member(db, admin, member_id)
    m.status = "active"
    db.commit()
    invalidate_faces(m.org_id)
    return user_out(m, _dept_names(db, admin.org_id))


@router.delete("/{member_id}")
def delete_member(member_id: int, admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    m = _member(db, admin, member_id)
    if m.role == "owner" or m.id == admin.id:
        raise HTTPException(403, "This account can't be deleted")
    db.query(Attendance).filter(Attendance.user_id == m.id).delete()
    db.delete(m)
    db.commit()
    invalidate_faces(admin.org_id)
    return {"ok": True}


@router.post("/{member_id}/face")
async def enroll_face(member_id: int, image: UploadFile = File(...), admin: User = Depends(admin_user),
                      db: Session = Depends(get_db)):
    m = _member(db, admin, member_id)
    data = await image.read(MAX_UPLOAD + 1)
    if len(data) > MAX_UPLOAD:
        raise HTTPException(413, "Photo is larger than 6 MB")
    try:
        vec = face.embed(data)
    except face.FaceError as e:
        raise HTTPException(422, str(e))
    m.embedding, m.enrolled_at = face.to_bytes(vec), now_utc()
    db.commit()
    invalidate_faces(m.org_id)
    return user_out(m, _dept_names(db, admin.org_id))


@router.delete("/{member_id}/face")
def remove_face(member_id: int, admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    m = _member(db, admin, member_id)
    m.embedding, m.enrolled_at = None, None
    db.commit()
    invalidate_faces(m.org_id)
    return user_out(m, _dept_names(db, admin.org_id))


@router.get("/{member_id}/calendar")
def calendar(member_id: int, days: int = 365, admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    m = _member(db, admin, member_id)
    return member_calendar(db, db.get(Organization, admin.org_id), m, min(max(days, 7), 371))
