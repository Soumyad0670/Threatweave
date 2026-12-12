"""
Analytics API Routes
"""

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.dependencies import get_db
from app.core.security import get_current_user
from app.services import AnalyticsService

router = APIRouter()


@router.get("/logs/stats")
async def get_log_stats(
    current_user_id: int = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get log statistics"""
    return AnalyticsService.get_log_stats(db)


@router.get("/alerts/by-severity")
async def get_alerts_by_severity(
    current_user_id: int = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get alerts grouped by severity"""
    return AnalyticsService.get_alerts_by_severity(db)


@router.get("/alerts/by-type")
async def get_alerts_by_type(
    current_user_id: int = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get alerts grouped by type"""
    return AnalyticsService.get_alerts_by_type(db)


@router.get("/logs/top-sources")
async def get_top_sources(
    limit: int = Query(10, ge=1, le=100),
    current_user_id: int = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get top source IPs"""
    sources = AnalyticsService.get_top_source_ips(db, limit)
    return {"sources": sources}


@router.get("/alerts/trends")
async def get_alert_trends(
    hours: int = Query(24, ge=1, le=720),
    current_user_id: int = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get alert trends"""
    trends = AnalyticsService.get_hourly_alert_trend(db, hours)
    return {"trends": trends}


@router.get("/dashboard/summary")
async def get_dashboard_summary(
    current_user_id: int = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get complete dashboard summary"""
    return AnalyticsService.get_dashboard_summary(db)
