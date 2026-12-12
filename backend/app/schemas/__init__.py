"""
Pydantic Schemas for API
"""

from pydantic import BaseModel, ConfigDict, EmailStr, Field
from typing import Optional, List, Dict, Any
from datetime import datetime
from enum import Enum


# User Schemas
class UserBase(BaseModel):
    username: str
    email: EmailStr
    full_name: str


class UserCreate(UserBase):
    password: str


class UserLogin(BaseModel):
    username: str
    password: str


class UserResponse(UserBase):
    id: int
    is_active: bool
    role: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# Log Schemas
class LogCreate(BaseModel):
    source_ip: str
    event_type: str
    resource: str
    action: str
    result: str = "success"
    raw_data: Optional[dict] = None
    timestamp: Optional[datetime] = None


class LogResponse(LogCreate):
    id: int
    user_id: int
    anomaly_score: Optional[float] = 0.0
    integrity_hash: Optional[str] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# Alert Schemas
class SeverityEnum(str, Enum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


class AlertCreate(BaseModel):
    log_id: int
    severity: SeverityEnum
    alert_type: str
    title: str
    description: str
    anomaly_score: float
    alert_metadata: Optional[Dict[str, Any]] = Field(default=None, alias="metadata")

    model_config = ConfigDict(populate_by_name=True)


class AlertResponse(BaseModel):
    id: int
    log_id: int
    severity: SeverityEnum
    alert_type: str
    title: str
    description: str
    anomaly_score: float
    is_resolved: bool
    alert_metadata: Optional[Dict[str, Any]] = Field(
        default=None,
        serialization_alias="metadata",
    )
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True, populate_by_name=True)


# Analytics Schemas
class AlertStats(BaseModel):
    total_alerts: int
    critical_alerts: int
    high_alerts: int
    medium_alerts: int
    low_alerts: int
    resolved_alerts: int
    unresolved_alerts: int
    avg_anomaly_score: float


class LogStats(BaseModel):
    total_logs: int
    unique_sources: int
    unique_events: int
    success_rate: float


# Graph Schemas
class GraphNode(BaseModel):
    id: str
    label: str
    node_type: str  # ip, user, resource, alert
    risk_score: float = 0.0
    event_count: int = 0
    metadata: Dict[str, Any] = Field(default_factory=dict)


class GraphEdge(BaseModel):
    id: str
    source: str
    target: str
    relationship: str
    severity: Optional[str] = None
    count: int = 1


class AttackPathResponse(BaseModel):
    nodes: List[GraphNode]
    edges: List[GraphEdge]
    attack_chains: List[Dict[str, Any]]
    neo4j_connected: bool


# Token Schema
class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
