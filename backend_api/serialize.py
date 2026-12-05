from .db import Organization, User


def org_out(o: Organization, admin: bool = False) -> dict:
    out = {
        "id": o.id, "name": o.name, "sector": o.sector, "timezone": o.timezone,
        "start_time": o.start_time.strftime("%H:%M"), "end_time": o.end_time.strftime("%H:%M"),
        "late_after_minutes": o.late_after_minutes,
        "working_days": sorted(o.working_weekdays),
    }
    if admin:
        out |= {"join_code": o.join_code, "match_threshold": o.match_threshold}
    return out


def user_out(u: User, departments: dict[int, str] | None = None) -> dict:
    return {
        "id": u.id, "name": u.name, "email": u.email, "member_code": u.member_code,
        "department_id": u.department_id,
        "department": (departments or {}).get(u.department_id) if u.department_id else None,
        "role": u.role, "status": u.status,
        "enrolled": u.embedding is not None,
        "enrolled_at": u.enrolled_at.isoformat() if u.enrolled_at else None,
        "created_at": u.created_at.isoformat() if u.created_at else None,
        "last_login_at": u.last_login_at.isoformat() if u.last_login_at else None,
    }
