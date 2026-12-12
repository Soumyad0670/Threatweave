"""
Alert Service
"""

from datetime import datetime, timedelta, timezone
from typing import List, Optional
from sqlalchemy import desc, func
from sqlalchemy.orm import Session

from app.models import Alert
from app.schemas import AlertCreate


class AlertService:
    """Alert Business Logic"""

    @staticmethod
    def create_alert(db: Session, alert: AlertCreate) -> Alert:
        """Create a new security alert"""
        severity_val = alert.severity.value if hasattr(alert.severity, "value") else str(alert.severity)
        db_alert = Alert(
            log_id=alert.log_id,
            severity=severity_val,
            alert_type=alert.alert_type,
            title=alert.title,
            description=alert.description,
            anomaly_score=alert.anomaly_score,
            alert_metadata=alert.alert_metadata,
        )
        db.add(db_alert)
        db.commit()
        db.refresh(db_alert)
        return db_alert

    @staticmethod
    def get_alerts(
        db: Session,
        skip: int = 0,
        limit: int = 100,
        severity: Optional[str] = None,
        is_resolved: Optional[bool] = None,
    ) -> List[Alert]:
        """Get alerts with pagination and optional filtering"""
        query = db.query(Alert)
        if severity:
            query = query.filter(Alert.severity == severity.lower())
        if is_resolved is not None:
            query = query.filter(Alert.is_resolved == is_resolved)
        return query.order_by(desc(Alert.created_at), desc(Alert.id)).offset(skip).limit(limit).all()

    @staticmethod
    def get_critical_alerts(db: Session, limit: int = 50) -> List[Alert]:
        """Get critical alerts"""
        return (
            db.query(Alert)
            .filter(Alert.severity == "critical")
            .order_by(desc(Alert.created_at))
            .limit(limit)
            .all()
        )

    @staticmethod
    def get_unresolved_alerts(db: Session, skip: int = 0, limit: int = 100) -> List[Alert]:
        """Get unresolved alerts"""
        return (
            db.query(Alert)
            .filter(Alert.is_resolved == False)
            .order_by(desc(Alert.created_at))
            .offset(skip)
            .limit(limit)
            .all()
        )

    @staticmethod
    def get_alert_by_id(db: Session, alert_id: int) -> Optional[Alert]:
        """Get alert by ID"""
        return db.query(Alert).filter(Alert.id == alert_id).first()

    @staticmethod
    def resolve_alert(db: Session, alert_id: int) -> Optional[Alert]:
        """Mark alert as resolved"""
        alert = AlertService.get_alert_by_id(db, alert_id)
        if alert:
            alert.is_resolved = True
            db.commit()
            db.refresh(alert)
        return alert

    @staticmethod
    def get_alert_stats(db: Session) -> dict:
        """Get alert statistics"""
        total_alerts = db.query(Alert).count()
        resolved_alerts = db.query(Alert).filter(Alert.is_resolved == True).count()
        stats = {
            "total_alerts": total_alerts,
            "critical_alerts": db.query(Alert).filter(Alert.severity == "critical").count(),
            "high_alerts": db.query(Alert).filter(Alert.severity == "high").count(),
            "medium_alerts": db.query(Alert).filter(Alert.severity == "medium").count(),
            "low_alerts": db.query(Alert).filter(Alert.severity == "low").count(),
            "resolved_alerts": resolved_alerts,
            "unresolved_alerts": total_alerts - resolved_alerts,
        }

        avg_score = db.query(func.avg(Alert.anomaly_score)).scalar()
        stats["avg_anomaly_score"] = round(float(avg_score), 4) if avg_score else 0.0

        return stats

    @staticmethod
    def get_recent_alerts(db: Session, hours: int = 24) -> List[Alert]:
        """Get alerts from last N hours"""
        since = datetime.now(timezone.utc) - timedelta(hours=hours)
        return (
            db.query(Alert)
            .filter(Alert.created_at >= since)
            .order_by(desc(Alert.created_at))
            .all()
        )
