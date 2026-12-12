"""
Logs API Routes
"""

from datetime import datetime, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.dependencies import get_db
from app.core.security import get_current_user
from app.schemas import AlertResponse, LogCreate, LogResponse
from app.services import LogService
from app.websocket.manager import manager

router = APIRouter()


class SimulateRequest(BaseModel):
    scenario: str = "brute_force"  # brute_force, data_exfiltration, privilege_escalation, port_scan, normal_traffic
    source_ip: Optional[str] = None


SCENARIO_TEMPLATES = {
    "brute_force": [
        ("auth_failure", "/auth/login", "brute_force", "failure"),
        ("brute_force", "/auth/login", "brute_force", "failure"),
        ("privilege_escalation", "/api/admin/session", "escalate", "success"),
    ],
    "data_exfiltration": [
        ("api_abuse", "/api/keys", "scan", "success"),
        ("data_exfiltration", "/api/keys", "exfiltrate", "success"),
    ],
    "privilege_escalation": [
        ("auth_failure", "/auth/login", "authenticate", "failure"),
        ("privilege_escalation", "/api/admin/roles", "escalate", "success"),
    ],
    "port_scan": [
        ("port_scan", "/admin", "port_scan", "failure"),
        ("port_scan", "/.env", "scan", "failure"),
        ("port_scan", "/etc/passwd", "scan", "failure"),
    ],
    "normal_traffic": [
        ("login", "/auth/login", "authenticate", "success"),
        ("access", "/api/dashboard", "view", "success"),
    ],
}


@router.post("", response_model=LogResponse)
async def create_log(
    log: LogCreate,
    current_user_id: int = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Ingest a new security log, run ML scoring, and emit alerts over WebSocket."""
    db_log, created_alert, _ = LogService.ingest_log(db, log, current_user_id)

    log_payload = LogResponse.model_validate(db_log).model_dump(mode="json")
    await manager.broadcast_log(log_payload)

    if created_alert is not None:
        alert_payload = AlertResponse.model_validate(created_alert).model_dump(mode="json", by_alias=True)
        await manager.broadcast_alert(alert_payload)

    return db_log


@router.post("/simulate")
async def simulate_logs(
    req: SimulateRequest,
    current_user_id: int = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Simulate a realistic security event sequence through the full ML + alert pipeline."""
    steps = SCENARIO_TEMPLATES.get(req.scenario)
    if not steps:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unknown scenario '{req.scenario}'. Choose from: {', '.join(SCENARIO_TEMPLATES.keys())}",
        )

    ip = req.source_ip or ("10.0.4.22" if req.scenario == "normal_traffic" else "198.51.100.77")
    created_logs = []
    created_alerts = []

    for ev_type, resource, action, result in steps:
        log_in = LogCreate(
            source_ip=ip,
            event_type=ev_type,
            resource=resource,
            action=action,
            result=result,
            raw_data={"simulated": True, "scenario": req.scenario},
            timestamp=datetime.now(timezone.utc),
        )
        db_log, alert, _ = LogService.ingest_log(db, log_in, current_user_id)
        log_payload = LogResponse.model_validate(db_log).model_dump(mode="json")
        created_logs.append(log_payload)
        await manager.broadcast_log(log_payload)

        if alert is not None:
            alert_payload = AlertResponse.model_validate(alert).model_dump(mode="json", by_alias=True)
            created_alerts.append(alert_payload)
            await manager.broadcast_alert(alert_payload)

    return {
        "scenario": req.scenario,
        "logs_created": len(created_logs),
        "alerts_triggered": len(created_alerts),
        "logs": created_logs,
        "alerts": created_alerts,
    }


@router.get("", response_model=List[LogResponse])
async def get_logs(
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=1000),
    event_type: Optional[str] = Query(None),
    result: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    current_user_id: int = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get all logs with optional filters"""
    return LogService.get_logs(
        db,
        skip=skip,
        limit=limit,
        event_type=event_type,
        result=result,
        search=search,
    )


@router.get("/count/total")
async def get_log_count(
    current_user_id: int = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get total log count"""
    count = LogService.get_log_count(db)
    return {"total_logs": count}


@router.get("/by-user/{user_id}", response_model=List[LogResponse])
async def get_user_logs(
    user_id: int,
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=1000),
    current_user_id: int = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get logs for specific user"""
    return LogService.get_logs_by_user(db, user_id, skip=skip, limit=limit)


@router.get("/by-ip/{source_ip}", response_model=List[LogResponse])
async def get_logs_by_ip(
    source_ip: str,
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=1000),
    current_user_id: int = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get logs from specific source IP"""
    return LogService.get_logs_by_source_ip(db, source_ip, skip=skip, limit=limit)


@router.get("/{log_id}", response_model=LogResponse)
async def get_log(
    log_id: int,
    current_user_id: int = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get specific log by ID"""
    log = LogService.get_log_by_id(db, log_id)
    if not log:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Log not found",
        )
    return log
