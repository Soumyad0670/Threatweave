"""
Alerts API Routes
"""

from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.dependencies import get_db
from app.core.security import get_current_user
from app.schemas import AlertCreate, AlertResponse
from app.services import AlertService
from app.websocket.manager import manager

router = APIRouter()


@router.post("", response_model=AlertResponse)
async def create_alert(
    alert: AlertCreate,
    current_user_id: int = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Create a new alert"""
    db_alert = AlertService.create_alert(db, alert)
    alert_payload = AlertResponse.model_validate(db_alert).model_dump(mode="json", by_alias=True)
    await manager.broadcast_alert(alert_payload)
    return db_alert


@router.get("", response_model=List[AlertResponse])
async def get_alerts(
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=1000),
    severity: Optional[str] = Query(None),
    is_resolved: Optional[bool] = Query(None),
    current_user_id: int = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get alerts with optional severity & resolution filters"""
    return AlertService.get_alerts(db, skip=skip, limit=limit, severity=severity, is_resolved=is_resolved)


@router.get("/critical", response_model=List[AlertResponse])
async def get_critical_alerts(
    limit: int = Query(50, ge=1, le=500),
    current_user_id: int = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get critical alerts only"""
    return AlertService.get_critical_alerts(db, limit=limit)


@router.get("/unresolved", response_model=List[AlertResponse])
async def get_unresolved_alerts(
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=1000),
    current_user_id: int = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get unresolved alerts"""
    return AlertService.get_unresolved_alerts(db, skip=skip, limit=limit)


@router.get("/stats/summary")
async def get_alert_stats(
    current_user_id: int = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get alert statistics"""
    return AlertService.get_alert_stats(db)


@router.get("/{alert_id}", response_model=AlertResponse)
async def get_alert(
    alert_id: int,
    current_user_id: int = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get specific alert"""
    alert = AlertService.get_alert_by_id(db, alert_id)
    if not alert:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Alert not found",
        )
    return alert


@router.patch("/{alert_id}/resolve", response_model=AlertResponse)
async def resolve_alert(
    alert_id: int,
    current_user_id: int = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Resolve an alert"""
    alert = AlertService.resolve_alert(db, alert_id)
    if not alert:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Alert not found",
        )
    return alert
