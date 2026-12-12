"""
ML Intelligence API Routes
"""

from fastapi import APIRouter, Depends
import numpy as np
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.dependencies import get_db
from app.core.security import get_current_user
from app.ml.anomaly_model import FeatureExtractor, anomaly_detector
from app.models import Log

router = APIRouter()


def _build_ml_status(db: Session) -> dict:
    logs = db.query(Log.anomaly_score).all()
    scores = [float(row[0] or 0.0) for row in logs]
    buckets = {
        "benign (0.00-0.30)": sum(1 for s in scores if s < 0.30),
        "low (0.30-0.55)": sum(1 for s in scores if 0.30 <= s < 0.55),
        "elevated (0.55-0.75)": sum(1 for s in scores if 0.55 <= s < 0.75),
        "critical (0.75-1.00)": sum(1 for s in scores if s >= 0.75),
    }
    return {
        "model_type": "IsolationForest + Explainable Threat Engine",
        "is_trained": anomaly_detector.is_trained,
        "threshold": settings.ANOMALY_THRESHOLD,
        "training_samples": anomaly_detector.training_samples,
        "total_scored_logs": len(scores),
        "anomalous_logs": sum(1 for s in scores if s >= settings.ANOMALY_THRESHOLD),
        "score_distribution": buckets,
    }


@router.get("/status")
async def get_ml_status(
    current_user_id: int = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get ML anomaly model status and score distribution."""
    return _build_ml_status(db)


@router.post("/retrain")
async def retrain_model(
    current_user_id: int = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Retrain IsolationForest using baseline + verified normal operational logs."""
    anomaly_detector.ensure_baseline_model()

    normal_logs = (
        db.query(Log)
        .filter(Log.result == "success", Log.anomaly_score < settings.ANOMALY_THRESHOLD)
        .limit(500)
        .all()
    )
    if len(normal_logs) >= 5:
        log_dicts = [
            {
                "event_type": l.event_type,
                "timestamp": l.timestamp,
                "result": l.result,
                "resource": l.resource,
                "action": l.action,
            }
            for l in normal_logs
        ]
        X_db = FeatureExtractor.extract_batch_features(log_dicts)
        # Blend with synthetic baseline to keep feature manifold well-conditioned
        rng = np.random.default_rng(42)
        baseline_dicts = [
            {
                "event_type": ["login", "logout", "access"][i % 3],
                "timestamp": f"2026-01-15T{int(rng.integers(7, 21)):02d}:00:00",
                "result": "success",
                "resource": ["/api/users", "/api/dashboard", "/api/reports"][i % 3],
                "action": ["read", "view", "authenticate"][i % 3],
            }
            for i in range(180)
        ]
        X_base = FeatureExtractor.extract_batch_features(baseline_dicts)
        X_combined = np.vstack([X_base, X_db])
        anomaly_detector.train(X_combined, contamination=0.05)

    return {
        "message": "ML model retrained successfully",
        **_build_ml_status(db),
    }
