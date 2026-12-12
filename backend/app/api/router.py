"""
API Router - Main Entry Point
"""

from fastapi import APIRouter
from app.api.v1 import auth, logs, alerts, analytics, graph, ml

router = APIRouter()

# Include routers
router.include_router(auth.router, prefix="/auth", tags=["authentication"])
router.include_router(logs.router, prefix="/logs", tags=["logs"])
router.include_router(alerts.router, prefix="/alerts", tags=["alerts"])
router.include_router(analytics.router, prefix="/analytics", tags=["analytics"])
router.include_router(graph.router, prefix="/graph", tags=["graph"])
router.include_router(ml.router, prefix="/ml", tags=["ml"])
