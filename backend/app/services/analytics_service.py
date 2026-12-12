"""
Analytics Service
"""

from datetime import datetime, timedelta, timezone
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models import Alert, Log


class AnalyticsService:
    """Analytics Business Logic"""

    @staticmethod
    def get_log_stats(db: Session) -> dict:
        """Get log statistics"""
        total_logs = db.query(Log).count()
        unique_sources = db.query(func.count(func.distinct(Log.source_ip))).scalar() or 0
        unique_events = db.query(func.count(func.distinct(Log.event_type))).scalar() or 0

        success_count = db.query(Log).filter(Log.result == "success").count()
        success_rate = (success_count / total_logs * 100) if total_logs > 0 else 0.0

        anomalous_logs = db.query(Log).filter(Log.anomaly_score >= 0.65).count()

        return {
            "total_logs": total_logs,
            "unique_sources": unique_sources,
            "unique_events": unique_events,
            "success_rate": round(success_rate, 2),
            "anomalous_logs": anomalous_logs,
        }

    @staticmethod
    def get_alerts_by_severity(db: Session) -> dict:
        """Get alert distribution by severity"""
        return {
            "critical": db.query(Alert).filter(Alert.severity == "critical").count(),
            "high": db.query(Alert).filter(Alert.severity == "high").count(),
            "medium": db.query(Alert).filter(Alert.severity == "medium").count(),
            "low": db.query(Alert).filter(Alert.severity == "low").count(),
        }

    @staticmethod
    def get_alerts_by_type(db: Session) -> dict:
        """Get alert distribution by type"""
        result = db.query(Alert.alert_type, func.count(Alert.id)).group_by(Alert.alert_type).all()
        return {alert_type: count for alert_type, count in result}

    @staticmethod
    def get_top_source_ips(db: Session, limit: int = 10) -> list:
        """Get top source IPs by activity"""
        result = (
            db.query(
                Log.source_ip,
                func.count(Log.id),
                func.max(Log.anomaly_score),
            )
            .group_by(Log.source_ip)
            .order_by(func.count(Log.id).desc())
            .limit(limit)
            .all()
        )
        return [
            {"ip": ip, "count": count, "max_score": round(float(max_score or 0.0), 3)}
            for ip, count, max_score in result
        ]

    @staticmethod
    def get_hourly_alert_trend(db: Session, hours: int = 24) -> list:
        """Get alert count by hour for last N hours (dialect-safe for SQLite and PostgreSQL)."""
        since = datetime.now(timezone.utc) - timedelta(hours=hours)
        dialect = db.bind.dialect.name if db.bind is not None else "sqlite"

        if dialect == "postgresql":
            hour_expr = func.date_trunc("hour", Alert.created_at)
        else:
            hour_expr = func.strftime("%Y-%m-%d %H:00:00", Alert.created_at)

        result = (
            db.query(
                hour_expr.label("hour"),
                func.count(Alert.id).label("count"),
            )
            .filter(Alert.created_at >= since)
            .group_by("hour")
            .order_by("hour")
            .all()
        )

        return [{"timestamp": str(row[0]), "count": int(row[1])} for row in result]

    @staticmethod
    def get_dashboard_summary(db: Session) -> dict:
        """Get complete dashboard summary"""
        return {
            "log_stats": AnalyticsService.get_log_stats(db),
            "alerts_by_severity": AnalyticsService.get_alerts_by_severity(db),
            "alerts_by_type": AnalyticsService.get_alerts_by_type(db),
            "top_source_ips": AnalyticsService.get_top_source_ips(db),
            "alert_trends": AnalyticsService.get_hourly_alert_trend(db, hours=24),
        }
