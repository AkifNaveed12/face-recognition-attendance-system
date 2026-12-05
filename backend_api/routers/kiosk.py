import threading
from datetime import datetime

import numpy as np
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .. import face
from ..db import Attendance, Department, Organization, User, get_db
from ..logic import arrival_status, org_now
from ..security import admin_user, kiosk_org, kiosk_token

router = APIRouter(prefix="/kiosk", tags=["kiosk"])

CHECKOUT_AFTER_MIN = 30  # a second scan sooner than this is treated as a repeat, not a check-out
MAX_FRAME = 2 * 1024 * 1024

# org_id -> (user ids, embedding matrix); rebuilt lazily after any enrollment change
_faces: dict[int, tuple[list[int], np.ndarray]] = {}
_faces_lock = threading.Lock()


def invalidate_faces(org_id: int) -> None:
    _faces.pop(org_id, None)


def _gallery(db: Session, org_id: int) -> tuple[list[int], np.ndarray]:
    with _faces_lock:
        if org_id not in _faces:
            rows = db.execute(select(User.id, User.embedding).where(
                User.org_id == org_id, User.status == "active", User.embedding.is_not(None))).all()
            ids = [r[0] for r in rows]
            matrix = np.stack([face.from_bytes(r[1]) for r in rows]) if rows else np.zeros((0, 128), np.float32)
            _faces[org_id] = (ids, matrix)
        return _faces[org_id]


@router.post("/session")
def start_session(admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    """Issue a kiosk-only token so the entrance device never holds an admin session."""
    return {"token": kiosk_token(db.get(Organization, admin.org_id))}


@router.post("/revoke")
def revoke_sessions(admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    org = db.get(Organization, admin.org_id)
    org.kiosk_version += 1
    db.commit()
    return {"ok": True}


@router.get("/me")
def kiosk_me(org: Organization = Depends(kiosk_org), db: Session = Depends(get_db)):
    ids, _ = _gallery(db, org.id)
    return {"org_name": org.name, "sector": org.sector, "enrolled": len(ids), "now": org_now(org).isoformat()}


@router.post("/identify")
async def identify(frame: UploadFile = File(...), org: Organization = Depends(kiosk_org), db: Session = Depends(get_db)):
    data = await frame.read(MAX_FRAME + 1)
    if len(data) > MAX_FRAME:
        raise HTTPException(413, "Frame too large")
    try:
        probe = face.embed(data)
    except face.FaceError as e:
        return {"result": "no_face", "message": str(e)}

    user_id, score = face.best_match(probe, *_gallery(db, org.id))
    if user_id is None or score < org.match_threshold:
        return {"result": "unknown", "score": round(score, 3)}

    user = db.get(User, user_id)
    dept = db.get(Department, user.department_id) if user.department_id else None
    now = org_now(org)
    clock = now.time().replace(microsecond=0)
    person = {"name": user.name, "department": dept.name if dept else None, "score": round(score, 3)}

    rec = db.scalar(select(Attendance).where(Attendance.user_id == user.id, Attendance.day == now.date()))
    if rec is None:
        rec = Attendance(org_id=org.id, user_id=user.id, day=now.date(), check_in=clock,
                         status=arrival_status(org, clock), source="kiosk", score=score)
        db.add(rec)
        try:
            db.commit()
        except IntegrityError:  # two kiosks matched the same person at once
            db.rollback()
            return {"result": "already", **person}
        return {"result": "checked_in", "time": clock.strftime("%H:%M"), "status": rec.status, **person}

    minutes_in = (now - datetime.combine(now.date(), rec.check_in)).total_seconds() / 60
    if org.sector == "office" and rec.check_out is None and minutes_in >= CHECKOUT_AFTER_MIN:
        rec.check_out = clock
        db.commit()
        hours = round(minutes_in / 60, 1)
        return {"result": "checked_out", "time": clock.strftime("%H:%M"), "hours": hours, **person}

    return {"result": "already", "time": rec.check_in.strftime("%H:%M"),
            "check_out": rec.check_out.strftime("%H:%M") if rec.check_out else None, **person}
