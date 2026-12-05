import csv
import io
from datetime import date, time, timedelta

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import Attendance, Department, Organization, User, get_db
from ..logic import (
    arrival_status, day_status, joined_on, member_calendar, minutes, org_now, records_between, summarize,
    tracked_members,
)
from ..security import active_user, admin_user

router = APIRouter(tags=["attendance"])
MAX_RANGE_DAYS = 370


def _range(org: Organization, start: date | None, end: date | None) -> tuple[date, date]:
    today = org_now(org).date()
    end = min(end or today, today)
    start = start or end - timedelta(days=29)
    if start > end:
        raise HTTPException(422, "Start date is after end date")
    if (end - start).days > MAX_RANGE_DAYS:
        raise HTTPException(422, "Pick a range of a year or less")
    return start, end


def _dept_names(db: Session, org_id: int) -> dict[int, str]:
    return dict(db.execute(select(Department.id, Department.name).where(Department.org_id == org_id)).all())


@router.get("/me/calendar")
def my_calendar(days: int = 365, user: User = Depends(active_user), db: Session = Depends(get_db)):
    return member_calendar(db, db.get(Organization, user.org_id), user, min(max(days, 7), 371))


@router.get("/attendance/day")
def day_register(day: date | None = None, department_id: int | None = None,
                 admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    """Every tracked person for one day, with their status: the 'who is missing' view."""
    org = db.get(Organization, admin.org_id)
    now = org_now(org)
    day = day or now.date()
    members = tracked_members(db, org, department_id)
    recs = {r.user_id: r for r in records_between(db, org, day, day, [m.id for m in members])}
    depts = _dept_names(db, org.id)
    rows = []
    for m in members:
        r = recs.get(m.id)
        rows.append({
            "user_id": m.id, "name": m.name, "member_code": m.member_code,
            "department": depts.get(m.department_id), "enrolled": m.embedding is not None,
            "status": day_status(org, day, r, joined_on(org, m), now),
            "record_id": r.id if r else None,
            "check_in": r.check_in.strftime("%H:%M") if r else None,
            "check_out": r.check_out.strftime("%H:%M") if r and r.check_out else None,
            "source": r.source if r else None, "score": round(r.score, 3) if r and r.score else None,
            "note": r.note if r else None,
        })
    return {"date": day.isoformat(), "is_working_day": day.weekday() in org.working_weekdays, "rows": rows}


class ManualIn(BaseModel):
    user_id: int
    day: date
    check_in: time
    check_out: time | None = None
    note: str | None = Field(default=None, max_length=200)


@router.put("/attendance/manual")
def manual_mark(body: ManualIn, admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    org = db.get(Organization, admin.org_id)
    m = db.get(User, body.user_id)
    if not m or m.org_id != org.id:
        raise HTTPException(404, "Person not found")
    if body.day > org_now(org).date():
        raise HTTPException(422, "Can't mark attendance for a future day")
    if body.check_out and body.check_out <= body.check_in:
        raise HTTPException(422, "Check-out must be after check-in")
    rec = db.scalar(select(Attendance).where(Attendance.user_id == m.id, Attendance.day == body.day))
    if rec is None:
        rec = Attendance(org_id=org.id, user_id=m.id, day=body.day)
        db.add(rec)
    rec.check_in, rec.check_out = body.check_in, body.check_out
    rec.status, rec.source, rec.note, rec.score = arrival_status(org, body.check_in), "manual", body.note, None
    db.commit()
    return {"id": rec.id, "status": rec.status}


@router.delete("/attendance/{record_id}")
def delete_record(record_id: int, admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    rec = db.get(Attendance, record_id)
    if not rec or rec.org_id != admin.org_id:
        raise HTTPException(404, "Record not found")
    db.delete(rec)
    db.commit()
    return {"ok": True}


def _per_member(db: Session, org: Organization, start: date, end: date, department_id: int | None):
    members = tracked_members(db, org, department_id)
    recs: dict[int, dict[date, Attendance]] = {}
    for r in records_between(db, org, start, end, [m.id for m in members]):
        recs.setdefault(r.user_id, {})[r.day] = r
    now = org_now(org)
    for m in members:
        mine, joined = recs.get(m.id, {}), joined_on(org, m)
        days = []
        d = start
        while d <= end:
            days.append({"date": d, "status": day_status(org, d, mine.get(d), joined, now), "rec": mine.get(d)})
            d += timedelta(days=1)
        yield m, days, mine


@router.get("/attendance/summary")
def summary(start: date | None = None, end: date | None = None, department_id: int | None = None,
            admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    org = db.get(Organization, admin.org_id)
    start, end = _range(org, start, end)
    depts = _dept_names(db, org.id)
    rows = [{"user_id": m.id, "name": m.name, "member_code": m.member_code, "department": depts.get(m.department_id),
             **summarize(days, mine.values())}
            for m, days, mine in _per_member(db, org, start, end, department_id)]
    return {"start": start.isoformat(), "end": end.isoformat(), "rows": rows}


@router.get("/attendance/export")
def export_csv(start: date | None = None, end: date | None = None, department_id: int | None = None,
               admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    org = db.get(Organization, admin.org_id)
    start, end = _range(org, start, end)
    depts = _dept_names(db, org.id)
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["Date", "Name", "ID", "Department", "Status", "Check in", "Check out", "Hours", "Source", "Note"])
    for m, days, _ in _per_member(db, org, start, end, department_id):
        for d in days:
            if d["status"] in ("none", "off"):
                continue
            r = d["rec"]
            hours = round((minutes(r.check_out) - minutes(r.check_in)) / 60, 2) if r and r.check_out else ""
            w.writerow([d["date"].isoformat(), m.name, m.member_code or "", depts.get(m.department_id, ""),
                        d["status"], r.check_in.strftime("%H:%M") if r else "",
                        r.check_out.strftime("%H:%M") if r and r.check_out else "", hours,
                        r.source if r else "", (r.note or "") if r else ""])
    name = f"attendance_{start.isoformat()}_{end.isoformat()}.csv"
    return StreamingResponse(iter([buf.getvalue()]), media_type="text/csv",
                             headers={"Content-Disposition": f'attachment; filename="{name}"'})
