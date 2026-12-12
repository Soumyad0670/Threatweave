"""
SQLAlchemy Models
"""

from sqlalchemy import Column, Integer, String, DateTime, Float, Boolean, Text, JSON
from sqlalchemy.sql import func
from app.db.base import Base


class User(Base):
    """User Model"""
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(255), unique=True, index=True)
    email = Column(String(255), unique=True, index=True)
    hashed_password = Column(String(255))
    full_name = Column(String(255))
    is_active = Column(Boolean, default=True)
    role = Column(String(50), default="user")  # user, admin
    created_at = Column(DateTime, server_default=func.now())
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now())


class Log(Base):
    """Security Log Model"""
    __tablename__ = "logs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, index=True)
    source_ip = Column(String(45), index=True)
    event_type = Column(String(100), index=True)
    resource = Column(String(500))
    action = Column(String(100))
    result = Column(String(50))  # success, failure
    anomaly_score = Column(Float, default=0.0)
    integrity_hash = Column(String(64), nullable=True)
    raw_data = Column(JSON)
    timestamp = Column(DateTime, index=True)
    created_at = Column(DateTime, server_default=func.now())


class Alert(Base):
    """Security Alert Model"""
    __tablename__ = "alerts"

    id = Column(Integer, primary_key=True, index=True)
    log_id = Column(Integer, index=True)
    severity = Column(String(20), index=True)  # low, medium, high, critical
    alert_type = Column(String(100), index=True)
    title = Column(String(500))
    description = Column(Text)
    anomaly_score = Column(Float)
    is_resolved = Column(Boolean, default=False)
    alert_metadata = Column("metadata", JSON, nullable=True)
    created_at = Column(DateTime, server_default=func.now(), index=True)
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now())


class Audit(Base):
    """Audit Trail Model"""
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, index=True)
    action = Column(String(255))
    resource_type = Column(String(100))
    resource_id = Column(Integer)
    details = Column(JSON)
    ip_address = Column(String(45))
    user_agent = Column(String(500))
    created_at = Column(DateTime, server_default=func.now(), index=True)
