from datetime import date, datetime, time, timezone

from sqlalchemy import (
    Date, DateTime, Float, ForeignKey, Index, Integer, LargeBinary, String, Time,
    UniqueConstraint, create_engine,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, sessionmaker

from .config import DATABASE_URL

if DATABASE_URL.startswith("sqlite"):
    engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})
else:
    # prepare_threshold=None: Neon's pooled endpoint runs PgBouncer in transaction mode
    engine = create_engine(
        DATABASE_URL, pool_pre_ping=True, pool_size=5, max_overflow=5, pool_recycle=300,
        connect_args={"prepare_threshold": None},
    )

SessionLocal = sessionmaker(bind=engine, expire_on_commit=False)


def now_utc() -> datetime:
    return datetime.now(timezone.utc)


class Base(DeclarativeBase):
    pass


class Organization(Base):
    __tablename__ = "organizations"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    sector: Mapped[str] = mapped_column(String(10))  # "office" | "school"
    timezone: Mapped[str] = mapped_column(String(64), default="UTC")
    start_time: Mapped[time] = mapped_column(Time, default=time(9, 0))
    end_time: Mapped[time] = mapped_column(Time, default=time(17, 0))
    late_after_minutes: Mapped[int] = mapped_column(Integer, default=10)
    working_days: Mapped[str] = mapped_column(String(20), default="0,1,2,3,4")  # Monday = 0
    match_threshold: Mapped[float] = mapped_column(Float, default=0.40)
    join_code: Mapped[str] = mapped_column(String(16), unique=True)
    kiosk_version: Mapped[int] = mapped_column(Integer, default=1)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)

    @property
    def working_weekdays(self) -> set[int]:
        return {int(d) for d in self.working_days.split(",") if d.strip()}


class Department(Base):
    __tablename__ = "departments"
    __table_args__ = (UniqueConstraint("org_id", "name"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    org_id: Mapped[int] = mapped_column(ForeignKey("organizations.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(80))


class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)
    org_id: Mapped[int] = mapped_column(ForeignKey("organizations.id", ondelete="CASCADE"), index=True)
    email: Mapped[str] = mapped_column(String(254), unique=True)
    name: Mapped[str] = mapped_column(String(120))
    member_code: Mapped[str | None] = mapped_column(String(40))
    department_id: Mapped[int | None] = mapped_column(ForeignKey("departments.id", ondelete="SET NULL"))
    role: Mapped[str] = mapped_column(String(10), default="member")  # owner | admin | member
    status: Mapped[str] = mapped_column(String(10), default="active")  # pending | active | disabled
    password_hash: Mapped[str] = mapped_column(String(100))
    embedding: Mapped[bytes | None] = mapped_column(LargeBinary)  # float32[128], L2-normalised
    enrolled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    @property
    def is_admin(self) -> bool:
        return self.role in ("owner", "admin")


class Attendance(Base):
    __tablename__ = "attendance_records"
    __table_args__ = (UniqueConstraint("user_id", "day"), Index("ix_att_org_day", "org_id", "day"))
    id: Mapped[int] = mapped_column(primary_key=True)
    org_id: Mapped[int] = mapped_column(ForeignKey("organizations.id", ondelete="CASCADE"))
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    day: Mapped[date] = mapped_column(Date)
    check_in: Mapped[time] = mapped_column(Time)  # org-local wall clock
    check_out: Mapped[time | None] = mapped_column(Time)
    status: Mapped[str] = mapped_column(String(10))  # present | late
    source: Mapped[str] = mapped_column(String(10), default="kiosk")  # kiosk | manual
    score: Mapped[float | None] = mapped_column(Float)
    note: Mapped[str | None] = mapped_column(String(200))


def create_tables() -> None:
    # shortcut: create_all only adds missing tables; add Alembic before the first post-launch schema change
    Base.metadata.create_all(engine)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
