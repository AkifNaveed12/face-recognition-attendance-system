from datetime import time

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..db import Department, Organization, User, get_db
from ..security import active_user, admin_user
from ..serialize import org_out
from .auth import _TIMEZONES, new_join_code

router = APIRouter(prefix="/org", tags=["org"])


@router.get("")
def get_org(user: User = Depends(active_user), db: Session = Depends(get_db)):
    return org_out(db.get(Organization, user.org_id), admin=user.is_admin)


class OrgPatch(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    sector: str | None = Field(default=None, pattern="^(office|school)$")
    timezone: str | None = None
    start_time: time | None = None
    end_time: time | None = None
    late_after_minutes: int | None = Field(default=None, ge=0, le=240)
    working_days: list[int] | None = None
    match_threshold: float | None = Field(default=None, ge=0.3, le=0.7)

    @field_validator("timezone")
    @classmethod
    def known_tz(cls, v):
        if v is not None and v not in _TIMEZONES:
            raise ValueError("Unknown timezone")
        return v

    @field_validator("working_days")
    @classmethod
    def weekdays(cls, v):
        if v is not None and (not v or any(d not in range(7) for d in v)):
            raise ValueError("Pick at least one working day")
        return v


@router.patch("")
def update_org(body: OrgPatch, user: User = Depends(admin_user), db: Session = Depends(get_db)):
    org = db.get(Organization, user.org_id)
    data = body.model_dump(exclude_none=True)
    if "working_days" in data:
        data["working_days"] = ",".join(str(d) for d in sorted(set(data["working_days"])))
    start, end = data.get("start_time", org.start_time), data.get("end_time", org.end_time)
    if end <= start:
        raise HTTPException(422, "Day end must be after day start")
    for k, v in data.items():
        setattr(org, k, v)
    db.commit()
    return org_out(org, admin=True)


@router.post("/join-code")
def rotate_join_code(user: User = Depends(admin_user), db: Session = Depends(get_db)):
    org = db.get(Organization, user.org_id)
    org.join_code = new_join_code()
    db.commit()
    return {"join_code": org.join_code}


# ---------------- departments ----------------

@router.get("/departments")
def list_departments(user: User = Depends(active_user), db: Session = Depends(get_db)):
    counts = dict(db.execute(
        select(User.department_id, func.count()).where(User.org_id == user.org_id, User.role == "member",
                                                       User.status == "active").group_by(User.department_id)
    ).all())
    depts = db.scalars(select(Department).where(Department.org_id == user.org_id).order_by(Department.name))
    return [{"id": d.id, "name": d.name, "members": counts.get(d.id, 0)} for d in depts]


class DeptIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)


def _dept(db: Session, user: User, dept_id: int) -> Department:
    d = db.get(Department, dept_id)
    if not d or d.org_id != user.org_id:
        raise HTTPException(404, "Department not found")
    return d


@router.post("/departments")
def create_department(body: DeptIn, user: User = Depends(admin_user), db: Session = Depends(get_db)):
    d = Department(org_id=user.org_id, name=body.name.strip())
    db.add(d)
    try:
        db.commit()
    except IntegrityError:
        raise HTTPException(409, "A department with that name already exists")
    return {"id": d.id, "name": d.name, "members": 0}


@router.patch("/departments/{dept_id}")
def rename_department(dept_id: int, body: DeptIn, user: User = Depends(admin_user), db: Session = Depends(get_db)):
    d = _dept(db, user, dept_id)
    d.name = body.name.strip()
    try:
        db.commit()
    except IntegrityError:
        raise HTTPException(409, "A department with that name already exists")
    return {"id": d.id, "name": d.name}


@router.delete("/departments/{dept_id}")
def delete_department(dept_id: int, user: User = Depends(admin_user), db: Session = Depends(get_db)):
    d = _dept(db, user, dept_id)
    # SQLite doesn't enforce ON DELETE SET NULL without a pragma, so unassign explicitly
    for m in db.scalars(select(User).where(User.department_id == d.id)):
        m.department_id = None
    db.delete(d)
    db.commit()
    return {"ok": True}
