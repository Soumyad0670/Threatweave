"""
Log Service - Ingestion, Integrity Hashing, ML Scoring & Alert Pipeline
"""

from datetime import datetime, timezone
import hashlib
from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy import desc, or_
from sqlalchemy.orm import Session

from app.ml.anomaly_model import anomaly_detector
from app.models import Alert, Log
from app.schemas import LogCreate


class LogService:
    """Log Business Logic"""

    @staticmethod
    def compute_integrity_hash(
        user_id: int,
        source_ip: str,
        event_type: str,
        resource: str,
        action: str,
        result: str,
        timestamp: datetime,
    ) -> str:
        """Compute deterministic SHA-256 integrity hash for tamper verification."""
        payload = f"{user_id}|{source_ip}|{event_type}|{resource}|{action}|{result}|{timestamp.isoformat()}"
        return hashlib.sha256(payload.encode("utf-8")).hexdigest()

    @staticmethod
    def ingest_log(
        db: Session,
        log: LogCreate,
        user_id: int,
    ) -> Tuple[Log, Optional[Alert], Dict[str, Any]]:
        """
        Ingest a log, compute integrity hash, score with ML AnomalyDetector,
        and generate a security alert when an anomaly is detected.
        """
        event_ts = log.timestamp or datetime.now(timezone.utc)
        analysis = anomaly_detector.analyze_log(
            {
                "source_ip": log.source_ip,
                "event_type": log.event_type,
                "resource": log.resource,
                "action": log.action,
                "result": log.result,
                "timestamp": event_ts,
                "raw_data": log.raw_data,
            }
        )

        integrity_hash = LogService.compute_integrity_hash(
            user_id=user_id,
            source_ip=log.source_ip,
            event_type=log.event_type,
            resource=log.resource,
            action=log.action,
            result=log.result,
            timestamp=event_ts,
        )

        db_log = Log(
            user_id=user_id,
            source_ip=log.source_ip,
            event_type=log.event_type,
            resource=log.resource,
            action=log.action,
            result=log.result,
            anomaly_score=analysis["anomaly_score"],
            integrity_hash=integrity_hash,
            raw_data=log.raw_data,
            timestamp=event_ts,
        )
        db.add(db_log)
        db.commit()
        db.refresh(db_log)

        created_alert: Optional[Alert] = None
        if analysis["is_anomaly"]:
            created_alert = Alert(
                log_id=db_log.id,
                severity=analysis["severity"],
                alert_type=analysis["alert_type"],
                title=analysis["title"],
                description=analysis["explanation"],
                anomaly_score=analysis["anomaly_score"],
                alert_metadata={
                    "source_ip": log.source_ip,
                    "resource": log.resource,
                    "action": log.action,
                    "event_type": log.event_type,
                    "ml_score": analysis["ml_score"],
                    "indicators": analysis["indicators"],
                    "integrity_hash": integrity_hash,
                },
            )
            db.add(created_alert)
            db.commit()
            db.refresh(created_alert)

        return db_log, created_alert, analysis

    @staticmethod
    def create_log(db: Session, log: LogCreate, user_id: int) -> Log:
        """Create a new security log through the intelligence pipeline."""
        db_log, _, _ = LogService.ingest_log(db, log, user_id)
        return db_log

    @staticmethod
    def get_logs(
        db: Session,
        skip: int = 0,
        limit: int = 100,
        event_type: Optional[str] = None,
        result: Optional[str] = None,
        search: Optional[str] = None,
    ) -> List[Log]:
        """Get logs with pagination and optional filters."""
        query = db.query(Log)
        if event_type:
            query = query.filter(Log.event_type == event_type)
        if result:
            query = query.filter(Log.result == result)
        if search:
            like_term = f"%{search}%"
            query = query.filter(
                or_(
                    Log.source_ip.ilike(like_term),
                    Log.event_type.ilike(like_term),
                    Log.resource.ilike(like_term),
                    Log.action.ilike(like_term),
                )
            )
        return query.order_by(desc(Log.timestamp), desc(Log.id)).offset(skip).limit(limit).all()

    @staticmethod
    def get_logs_by_user(db: Session, user_id: int, skip: int = 0, limit: int = 100) -> List[Log]:
        """Get logs for specific user"""
        return (
            db.query(Log)
            .filter(Log.user_id == user_id)
            .order_by(desc(Log.timestamp), desc(Log.id))
            .offset(skip)
            .limit(limit)
            .all()
        )

    @staticmethod
    def get_logs_by_source_ip(db: Session, source_ip: str, skip: int = 0, limit: int = 100) -> List[Log]:
        """Get logs from specific source IP"""
        return (
            db.query(Log)
            .filter(Log.source_ip == source_ip)
            .order_by(desc(Log.timestamp), desc(Log.id))
            .offset(skip)
            .limit(limit)
            .all()
        )

    @staticmethod
    def get_log_by_id(db: Session, log_id: int) -> Optional[Log]:
        """Get log by ID"""
        return db.query(Log).filter(Log.id == log_id).first()

    @staticmethod
    def get_log_count(db: Session) -> int:
        """Get total log count"""
        return db.query(Log).count()
