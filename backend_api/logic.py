from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session

from .db import Attendance, Organization, User


def org_now(org: Organization) -> datetime:
    return datetime.now(ZoneInfo(org.timezone)).replace(tzinfo=None)


def joined_on(org: Organization, user: User) -> date:
    created = user.created_at
    if created.tzinfo is None:  # SQLite drops tzinfo
        from datetime import timezone
        created = created.replace(tzinfo=timezone.utc)
    return created.astimezone(ZoneInfo(org.timezone)).date()


def arrival_status(org: Organization, check_in: time) -> str:
    cutoff = datetime.combine(date.min, org.start_time) + timedelta(minutes=org.late_after_minutes)
    return "late" if check_in > cutoff.time() else "present"


def day_status(org: Organization, d: date, rec: Attendance | None, joined: date, now: datetime) -> str:
    """present | late | absent | pending (today, not in yet) | off (non-working day) | none (before joining / future)"""
    if rec:
        return rec.status
    if d < joined or d > now.date():
        return "none"
    if d.weekday() not in org.working_weekdays:
        return "off"
    if d == now.date() and now.time() < org.end_time:
        return "pending"
    return "absent"


def tracked_members(db: Session, org: Organization, department_id: int | None = None) -> list[User]:
    """Attendance is tracked for active members; admins run the workspace and are not counted."""
    q = select(User).where(User.org_id == org.id, User.role == "member", User.status == "active")
    if department_id:
        q = q.where(User.department_id == department_id)
    return list(db.scalars(q.order_by(User.name)))


def records_between(db: Session, org: Organization, start: date, end: date, user_ids=None) -> list[Attendance]:
    q = select(Attendance).where(Attendance.org_id == org.id, Attendance.day >= start, Attendance.day <= end)
    if user_ids is not None:
        q = q.where(Attendance.user_id.in_(user_ids))
    return list(db.scalars(q))


def minutes(t: time) -> int:
    return t.hour * 60 + t.minute


def fmt_minutes(m: float | None) -> str | None:
    return None if m is None else f"{int(m) // 60:02d}:{int(m) % 60:02d}"


def member_calendar(db: Session, org: Organization, user: User, days: int) -> dict:
    now = org_now(org)
    end = now.date()
    start = end - timedelta(days=days - 1)
    recs = {r.day: r for r in records_between(db, org, start, end, [user.id])}
    joined = joined_on(org, user)
    out = []
    d = start
    while d <= end:
        r = recs.get(d)
        out.append({
            "date": d.isoformat(),
            "status": day_status(org, d, r, joined, now),
            "check_in": r.check_in.strftime("%H:%M") if r else None,
            "check_out": r.check_out.strftime("%H:%M") if r and r.check_out else None,
        })
        d += timedelta(days=1)
    return {"days": out, "stats": summarize(out, recs.values())}


def summarize(days: list[dict], recs) -> dict:
    counted = [d for d in days if d["status"] in ("present", "late", "absent")]
    attended = [d for d in counted if d["status"] != "absent"]
    streak = longest = run = 0
    for d in counted:  # chronological
        run = run + 1 if d["status"] != "absent" else 0
        longest = max(longest, run)
    streak = run
    recs = list(recs)
    ins = [minutes(r.check_in) for r in recs]
    hours = [(minutes(r.check_out) - minutes(r.check_in)) / 60 for r in recs if r.check_out]
    return {
        "expected": len(counted),
        "present": sum(d["status"] == "present" for d in counted),
        "late": sum(d["status"] == "late" for d in counted),
        "absent": len(counted) - len(attended),
        "rate": round(100 * len(attended) / len(counted), 1) if counted else None,
        "streak": streak,
        "longest_streak": longest,
        "avg_check_in": fmt_minutes(sum(ins) / len(ins)) if ins else None,
        "avg_hours": round(sum(hours) / len(hours), 2) if hours else None,
    }
