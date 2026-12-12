"""
Attack Path Graph API Routes
"""

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.dependencies import get_db
from app.core.security import get_current_user
from app.schemas import AttackPathResponse
from app.services.graph_service import GraphService

router = APIRouter()
graph_service = GraphService()


@router.get("/attack-paths", response_model=AttackPathResponse)
async def get_attack_paths(
    limit: int = Query(120, ge=10, le=500),
    current_user_id: int = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Reconstruct attack paths across source IPs, resources, and triggered alerts."""
    return graph_service.build_attack_graph(db, limit=limit)


@router.get("/source/{source_ip}", response_model=AttackPathResponse)
async def get_attack_path_for_ip(
    source_ip: str,
    limit: int = Query(100, ge=10, le=500),
    current_user_id: int = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Reconstruct attack path focused on a specific source IP."""
    return graph_service.build_attack_graph(db, source_ip_filter=source_ip, limit=limit)
