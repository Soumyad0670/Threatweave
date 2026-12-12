"""
Database Session Management & Initial Seeding
"""

from datetime import datetime, timedelta, timezone
import os
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import settings

is_sqlite = settings.DATABASE_URL.startswith("sqlite")

engine_kwargs = {
    "pool_pre_ping": True,
    "echo": settings.DEBUG,
}

if is_sqlite:
    engine_kwargs["connect_args"] = {"check_same_thread": False}
else:
    engine_kwargs["pool_size"] = 20
    engine_kwargs["max_overflow"] = 0

engine = create_engine(settings.DATABASE_URL, **engine_kwargs)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def get_db_session() -> Session:
    """Get database session"""
    return SessionLocal()


def seed_demo_data(db: Session):
    """Seed initial demo operator and realistic security intelligence data when empty."""
    from app.core.security import hash_password
    from app.models import Alert, User
    from app.schemas import LogCreate
    from app.services.log_service import LogService

    if db.query(User).count() > 0:
        return

    admin = User(
        username="admin",
        email="admin@threatweave.io",
        full_name="Security Operations Admin",
        hashed_password=hash_password("password123"),
        role="admin",
        is_active=True,
    )
    analyst = User(
        username="analyst",
        email="analyst@threatweave.io",
        full_name="SOC Tier-2 Analyst",
        hashed_password=hash_password("analyst123"),
        role="user",
        is_active=True,
    )
    db.add_all([admin, analyst])
    db.commit()
    db.refresh(admin)

    now = datetime.now(timezone.utc)
    sample_events = [
        # Normal baseline activity
        ("10.0.1.15", "login", "/auth/login", "authenticate", "success", 180),
        ("10.0.1.15", "access", "/api/dashboard", "view", "success", 170),
        ("10.0.1.24", "login", "/auth/login", "authenticate", "success", 155),
        ("10.0.1.24", "access", "/api/reports", "read", "success", 140),
        ("10.0.2.10", "access", "/api/users", "list", "success", 125),
        ("10.0.2.18", "logout", "/auth/logout", "authenticate", "success", 110),
        # Attack Chain 1: External brute force -> credential abuse -> key exfiltration
        ("185.220.101.45", "port_scan", "/api/health", "port_scan", "failure", 95),
        ("185.220.101.45", "auth_failure", "/auth/login", "brute_force", "failure", 88),
        ("185.220.101.45", "brute_force", "/auth/login", "brute_force", "failure", 82),
        ("185.220.101.45", "privilege_escalation", "/api/admin/roles", "escalate", "success", 74),
        ("185.220.101.45", "data_exfiltration", "/api/keys", "exfiltrate", "success", 65),
        # Attack Chain 2: Insider / compromised host probing sensitive files
        ("45.142.212.61", "api_abuse", "/.env", "scan", "failure", 52),
        ("45.142.212.61", "access", "/etc/passwd", "dump", "failure", 44),
        ("45.142.212.61", "malware_execution", "/admin/exec", "exec", "success", 30),
        # Recent normal traffic
        ("10.0.1.15", "access", "/api/analytics", "read", "success", 18),
        ("10.0.3.9", "login", "/auth/login", "authenticate", "success", 8),
    ]

    created_alerts = []
    for ip, ev_type, resource, action, result, mins_ago in sample_events:
        log_in = LogCreate(
            source_ip=ip,
            event_type=ev_type,
            resource=resource,
            action=action,
            result=result,
            raw_data={"seeded": True, "sensor": "gateway-east-1"},
            timestamp=now - timedelta(minutes=mins_ago),
        )
        _, alert, _ = LogService.ingest_log(db, log_in, admin.id)
        if alert:
            created_alerts.append(alert)

    # Mark one older alert as resolved so triage metrics reflect resolved vs open
    if len(created_alerts) >= 3:
        oldest = db.query(Alert).filter(Alert.id == created_alerts[0].id).first()
        if oldest:
            oldest.is_resolved = True
            db.commit()


async def init_db():
    """Initialize database on startup"""
    from app.db.base import Base
    import app.models  # noqa: F401 - ensure all models are registered

    Base.metadata.create_all(bind=engine)
    if os.getenv("DISABLE_DEMO_SEED", "false").lower() != "true":
        db = SessionLocal()
        try:
            seed_demo_data(db)
        finally:
            db.close()
