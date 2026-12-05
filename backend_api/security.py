import time as _time
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone

from fastapi import Depends, HTTPException, Request, status
from jose import ExpiredSignatureError, JWTError, jwt
from passlib.context import CryptContext
from sqlalchemy.orm import Session

from .config import JWT_SECRET
from .db import Organization, User, get_db

ALGORITHM = "HS256"
pwd = CryptContext(schemes=["bcrypt"], deprecated="auto")


def hash_password(p: str) -> str:
    return pwd.hash(p)


def verify_password(p: str, h: str) -> bool:
    return pwd.verify(p, h)


def make_token(claims: dict, ttl: timedelta) -> str:
    return jwt.encode({**claims, "exp": datetime.now(timezone.utc) + ttl}, JWT_SECRET, algorithm=ALGORITHM)


def user_token(user: User) -> str:
    return make_token({"sub": str(user.id), "org": user.org_id, "role": user.role}, timedelta(hours=12))


def kiosk_token(org: Organization) -> str:
    return make_token({"sub": "kiosk", "org": org.id, "role": "kiosk", "kv": org.kiosk_version}, timedelta(days=180))


def _claims(request: Request) -> dict:
    auth = request.headers.get("Authorization", "")
    if not auth.startswith("Bearer "):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Not signed in")
    try:
        return jwt.decode(auth[7:], JWT_SECRET, algorithms=[ALGORITHM])
    except ExpiredSignatureError:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Session expired")
    except JWTError:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid session")


def current_user(request: Request, db: Session = Depends(get_db)) -> User:
    """Any signed-in user, including pending ones (they only see their own status)."""
    claims = _claims(request)
    if claims.get("role") == "kiosk":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Kiosk sessions cannot do this")
    user = db.get(User, int(claims["sub"]))
    if not user or user.status == "disabled":
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Account not available")
    return user


def active_user(user: User = Depends(current_user)) -> User:
    if user.status != "active":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Your account is waiting for admin approval")
    return user


def admin_user(user: User = Depends(active_user)) -> User:
    if not user.is_admin:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Admin access required")
    return user


def kiosk_org(request: Request, db: Session = Depends(get_db)) -> Organization:
    claims = _claims(request)
    if claims.get("role") != "kiosk":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Kiosk session required")
    org = db.get(Organization, claims["org"])
    if not org or org.kiosk_version != claims.get("kv"):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "This kiosk was signed out by an admin")
    return org


_hits: dict[str, deque] = defaultdict(deque)


def rate_limit(request: Request, limit: int = 10, window: int = 60) -> None:
    # shortcut: per-process memory; move to Redis if the API ever runs more than one instance
    key = f"{request.url.path}:{request.client.host if request.client else '?'}"
    q, now = _hits[key], _time.monotonic()
    while q and now - q[0] > window:
        q.popleft()
    if len(q) >= limit:
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "Too many attempts. Try again in a minute.")
    q.append(now)
