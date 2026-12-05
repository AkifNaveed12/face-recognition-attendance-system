from bisect import bisect_right
from collections import Counter, defaultdict
from datetime import date, timedelta

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import Department, Organization, User, get_db
from ..logic import fmt_minutes, joined_on, minutes, org_now, records_between, tracked_members
from ..security import admin_user

router = APIRouter(prefix="/analytics", tags=["analytics"])


def daily_counts(org: Organization, members: list[User], recs, start: date, end: date) -> list[dict]:
    """Per-day expected/present/late/absent in O(days + records), not O(people x days)."""
    now = org_now(org)
    joined = sorted(joined_on(org, m) for m in members)
    by_day: dict[date, Counter] = defaultdict(Counter)
    for r in recs:
        by_day[r.day][r.status] += 1
    out = []
    d = start
    while d <= end:
        c = by_day.get(d, Counter())
        attended = c["present"] + c["late"]
        working = d.weekday() in org.working_weekdays
        expected = bisect_right(joined, d) if working else attended
        open_day = d == now.date() and now.time() < org.end_time
        missing = max(expected - attended, 0)
        out.append({
            "date": d.isoformat(), "working": working, "expected": expected,
            "present": c["present"], "late": c["late"],
            "absent": 0 if open_day else missing, "pending": missing if open_day else 0,
            "rate": round(100 * attended / expected, 1) if expected else None,
        })
        d += timedelta(days=1)
    return out


@router.get("/overview")
def overview(days: int = 30, department_id: int | None = None, admin: User = Depends(admin_user),
             db: Session = Depends(get_db)):
    org = db.get(Organization, admin.org_id)
    days = min(max(days, 7), 365)
    now = org_now(org)
    end, start = now.date(), now.date() - timedelta(days=days - 1)
    members = tracked_members(db, org, department_id)
    ids = {m.id for m in members}
    recs = [r for r in records_between(db, org, start, end) if r.user_id in ids]
    trend = daily_counts(org, members, recs, start, end)
    today = trend[-1]
    today_recs = [r for r in recs if r.day == end]

    # arrival distribution in 15-minute buckets
    buckets = Counter((minutes(r.check_in) // 15) * 15 for r in recs)
    arrivals = [{"time": fmt_minutes(k), "count": buckets[k]} for k in sorted(buckets)]

    # weekday pattern over working days
    wd: dict[int, list[float]] = defaultdict(list)
    for t in trend:
        if t["working"] and t["rate"] is not None and (t["date"] != end.isoformat() or not today["pending"]):
            wd[date.fromisoformat(t["date"]).weekday()].append(t["rate"])
    weekdays = [{"weekday": k, "rate": round(sum(v) / len(v), 1)} for k, v in sorted(wd.items())]

    # departments
    depts = dict(db.execute(select(Department.id, Department.name).where(Department.org_id == org.id)).all())
    dept_members: dict[int | None, list[User]] = defaultdict(list)
    for m in members:
        dept_members[m.department_id].append(m)
    by_dept = []
    for dept_id, ms in dept_members.items():
        mids = {m.id for m in ms}
        series = daily_counts(org, ms, [r for r in recs if r.user_id in mids], start, end)
        exp = sum(s["expected"] for s in series if s["working"] and not s["pending"])
        att = sum(s["present"] + s["late"] for s in series if s["working"] and not s["pending"])
        by_dept.append({
            "id": dept_id, "name": depts.get(dept_id, "No department"), "members": len(ms),
            "present_today": sum(1 for r in today_recs if r.user_id in mids),
            "rate": round(100 * att / exp, 1) if exp else None,
            "late": sum(s["late"] for s in series),
        })
    by_dept.sort(key=lambda x: (x["rate"] is None, x["rate"] or 0))

    # who needs attention: lowest attendance / most late over the period
    per: dict[int, Counter] = defaultdict(Counter)
    for r in recs:
        per[r.user_id][r.status] += 1
    names = {m.id: m for m in members}
    working_days = [date.fromisoformat(t["date"]) for t in trend if t["working"] and not t["pending"]]
    people = []
    for m in members:
        j = joined_on(org, m)
        exp = sum(1 for d in working_days if d >= j)
        att = per[m.id]["present"] + per[m.id]["late"]
        if exp:
            people.append({"user_id": m.id, "name": m.name, "department": depts.get(m.department_id),
                           "rate": round(100 * min(att, exp) / exp, 1), "late": per[m.id]["late"],
                           "absent": max(exp - att, 0)})
    lowest = sorted([p for p in people if p["absent"]], key=lambda p: p["rate"])[:6]
    latest = sorted([p for p in people if p["late"]], key=lambda p: -p["late"])[:6]

    ins = [minutes(r.check_in) for r in recs]
    hours = [(minutes(r.check_out) - minutes(r.check_in)) / 60 for r in recs if r.check_out]
    period = [t for t in trend if t["working"] and not t["pending"]]
    p_exp = sum(t["expected"] for t in period)
    p_att = sum(t["present"] + t["late"] for t in period)

    recent = sorted(today_recs, key=lambda r: r.check_out or r.check_in, reverse=True)[:8]
    return {
        "sector": org.sector, "days": days, "members": len(members),
        "enrolled": sum(1 for m in members if m.embedding is not None),
        "today": {**today, "on_site": sum(1 for r in today_recs if r.check_out is None),
                  "checked_out": sum(1 for r in today_recs if r.check_out is not None)},
        "period": {
            "rate": round(100 * p_att / p_exp, 1) if p_exp else None,
            "on_time": round(100 * sum(1 for r in recs if r.status == "present") / len(recs), 1) if recs else None,
            "avg_check_in": fmt_minutes(sum(ins) / len(ins)) if ins else None,
            "avg_hours": round(sum(hours) / len(hours), 2) if hours else None,
            "late": sum(1 for r in recs if r.status == "late"),
        },
        "trend": trend, "arrivals": arrivals, "weekdays": weekdays, "departments": by_dept,
        "lowest": lowest, "most_late": latest,
        "recent": [{"name": names[r.user_id].name, "check_in": r.check_in.strftime("%H:%M"),
                    "check_out": r.check_out.strftime("%H:%M") if r.check_out else None, "status": r.status}
                   for r in recent],
        "start_time": org.start_time.strftime("%H:%M"),
    }


@router.get("/heatmap")
def heatmap(days: int = 182, admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    """Daily attendance rate per department, for GitHub-style heatmaps."""
    org = db.get(Organization, admin.org_id)
    days = min(max(days, 28), 371)
    end = org_now(org).date()
    start = end - timedelta(days=days - 1)
    members = tracked_members(db, org)
    recs = records_between(db, org, start, end, [m.id for m in members])
    depts = dict(db.execute(select(Department.id, Department.name).where(Department.org_id == org.id)).all())
    groups: dict[int | None, list[User]] = defaultdict(list)
    for m in members:
        groups[m.department_id].append(m)
    out = [{"id": None, "name": "Everyone", "members": len(members), "days": _cells(org, members, recs, start, end)}]
    for dept_id, ms in sorted(groups.items(), key=lambda kv: depts.get(kv[0], "~")):
        mids = {m.id for m in ms}
        out.append({"id": dept_id, "name": depts.get(dept_id, "No department"), "members": len(ms),
                    "days": _cells(org, ms, [r for r in recs if r.user_id in mids], start, end)})
    return {"start": start.isoformat(), "end": end.isoformat(), "groups": out}


def _cells(org, members, recs, start, end):
    return [{"date": c["date"], "rate": c["rate"] if c["working"] or c["present"] + c["late"] else None,
             "attended": c["present"] + c["late"], "expected": c["expected"], "pending": bool(c["pending"])}
            for c in daily_counts(org, members, recs, start, end)]
