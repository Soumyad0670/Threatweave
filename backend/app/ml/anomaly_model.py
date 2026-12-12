"""
ML Anomaly Detection Models & Threat Explanation Engine
"""

from datetime import datetime
import os
from typing import Any, Dict, List, Tuple
import joblib
import numpy as np
from sklearn.ensemble import IsolationForest

from app.core.config import settings


SUSPICIOUS_RESOURCES = (
    "/admin",
    "/etc/passwd",
    "/.env",
    "/api/keys",
    "/root",
    "/secrets",
    "/shadow",
    "wp-admin",
    "phpmyadmin",
    "metadata",
)

SUSPICIOUS_ACTIONS = {
    "brute_force": 0.85,
    "escalate": 0.9,
    "exfiltrate": 0.95,
    "dump": 0.88,
    "scan": 0.72,
    "port_scan": 0.75,
    "exec": 0.78,
    "drop": 0.85,
    "delete": 0.55,
    "export": 0.5,
}

HIGH_RISK_EVENTS = {
    "privilege_escalation": 0.92,
    "data_exfiltration": 0.95,
    "malware_execution": 0.96,
    "brute_force": 0.86,
    "port_scan": 0.76,
    "api_abuse": 0.78,
    "auth_failure": 0.68,
}


class FeatureExtractor:
    """Extract numerical features from security log events."""

    EVENT_ENCODING = {
        "login": 0,
        "logout": 1,
        "access": 2,
        "auth_failure": 3,
        "api_abuse": 4,
        "port_scan": 5,
        "brute_force": 6,
        "privilege_escalation": 7,
        "data_exfiltration": 8,
        "malware_execution": 9,
        "other": 10,
    }

    @staticmethod
    def _parse_hour(ts: Any) -> float:
        if isinstance(ts, datetime):
            return float(ts.hour) / 24.0
        if isinstance(ts, str) and ts:
            try:
                dt = datetime.fromisoformat(ts.replace("Z", "+00:00"))
                return float(dt.hour) / 24.0
            except ValueError:
                pass
        return 0.5

    @staticmethod
    def extract_features(log: Dict[str, Any]) -> np.ndarray:
        """Extract a 6-dimensional numerical feature vector from a log event."""
        event_type = str(log.get("event_type", "other")).lower()
        event_code = float(FeatureExtractor.EVENT_ENCODING.get(event_type, 10)) / 10.0

        hour_norm = FeatureExtractor._parse_hour(log.get("timestamp"))

        result = str(log.get("result", "success")).lower()
        is_failure = 1.0 if result in ("failure", "failed", "denied", "blocked", "error") else 0.0

        resource = str(log.get("resource", "")).lower()
        suspicious_resource = 1.0 if any(tok in resource for tok in SUSPICIOUS_RESOURCES) else 0.0
        resource_len = float(min(len(resource), 100)) / 100.0

        action = str(log.get("action", "")).lower()
        action_risk = float(SUSPICIOUS_ACTIONS.get(action, 0.1))

        return np.array(
            [event_code, hour_norm, is_failure, suspicious_resource, resource_len, action_risk],
            dtype=float,
        )

    @staticmethod
    def extract_batch_features(logs: List[Dict[str, Any]]) -> np.ndarray:
        """Extract features from multiple logs."""
        if not logs:
            return np.empty((0, 6), dtype=float)
        return np.array([FeatureExtractor.extract_features(log) for log in logs], dtype=float)


class AnomalyDetector:
    """Anomaly detection using Isolation Forest + explainable threat heuristics."""

    def __init__(self, model_path: str = settings.ML_MODEL_PATH):
        self.model_path = model_path
        self.model: IsolationForest | None = None
        self.is_trained = False
        self.training_samples = 0
        self.load_model()
        if not self.is_trained:
            self.ensure_baseline_model()

    def load_model(self):
        """Load trained model from disk."""
        if os.path.exists(self.model_path):
            try:
                loaded = joblib.load(self.model_path)
                if isinstance(loaded, dict) and "model" in loaded:
                    self.model = loaded["model"]
                    self.training_samples = int(loaded.get("training_samples", 200))
                else:
                    self.model = loaded
                    self.training_samples = 200
                self.is_trained = self.model is not None
            except Exception:
                self.is_trained = False
        else:
            self.is_trained = False

    def ensure_baseline_model(self):
        """Train an initial baseline IsolationForest on normal operational traffic."""
        rng = np.random.default_rng(42)
        n_samples = 240
        normal_logs = []
        normal_events = ["login", "logout", "access"]
        normal_resources = ["/api/users", "/api/dashboard", "/api/reports", "/api/profile", "/api/health"]
        normal_actions = ["read", "list", "view", "authenticate", "refresh"]

        for i in range(n_samples):
            hour = int(rng.integers(7, 21))
            normal_logs.append(
                {
                    "event_type": normal_events[i % len(normal_events)],
                    "timestamp": f"2026-01-15T{hour:02d}:{(i * 7) % 60:02d}:00",
                    "result": "success",
                    "resource": normal_resources[i % len(normal_resources)],
                    "action": normal_actions[i % len(normal_actions)],
                }
            )
        X_baseline = FeatureExtractor.extract_batch_features(normal_logs)
        self.train(X_baseline, contamination=0.05)

    def train(self, X_train: np.ndarray, contamination: float = 0.08):
        """Train anomaly detection model."""
        self.model = IsolationForest(
            contamination=contamination,
            random_state=42,
            n_estimators=120,
        )
        self.model.fit(X_train)
        self.is_trained = True
        self.training_samples = int(len(X_train))
        self.save_model()

    def save_model(self):
        """Save trained model to disk."""
        directory = os.path.dirname(self.model_path)
        if directory:
            os.makedirs(directory, exist_ok=True)
        if self.model is not None:
            joblib.dump(
                {"model": self.model, "training_samples": self.training_samples},
                self.model_path,
            )

    def _raw_model_score(self, x: np.ndarray) -> Tuple[int, float]:
        if not self.is_trained or self.model is None:
            return 1, 0.0
        prediction = int(self.model.predict([x])[0])
        # IsolationForest score_samples is roughly [-0.8, -0.3]; lower = more anomalous
        raw = float(self.model.score_samples([x])[0])
        normalized = float(np.clip((-raw - 0.35) / 0.45, 0.0, 1.0))
        return prediction, normalized

    def predict(self, X: np.ndarray) -> Tuple[np.ndarray, np.ndarray]:
        """Predict anomalies for a batch of feature vectors."""
        if not self.is_trained or self.model is None or len(X) == 0:
            return np.ones(len(X)), np.zeros(len(X))

        preds = self.model.predict(X)
        raw_scores = self.model.score_samples(X)
        scores = np.clip((-raw_scores - 0.35) / 0.45, 0.0, 1.0)
        return preds, scores

    def predict_single(self, x: np.ndarray) -> Tuple[int, float]:
        """Predict single sample: (prediction [-1 or 1], normalized score [0..1])."""
        return self._raw_model_score(x)

    def analyze_log(self, log: Dict[str, Any]) -> Dict[str, Any]:
        """
        Score a security log event and produce an explainable assessment.
        Returns score, is_anomaly, severity, alert_type, title, explanation, indicators.
        """
        features = FeatureExtractor.extract_features(log)
        prediction, ml_score = self.predict_single(features)

        event_type = str(log.get("event_type", "other")).lower()
        action = str(log.get("action", "")).lower()
        resource = str(log.get("resource", "")).lower()
        result = str(log.get("result", "success")).lower()
        source_ip = str(log.get("source_ip", "unknown"))

        indicators: List[str] = []
        rule_score = 0.0

        if event_type in HIGH_RISK_EVENTS:
            rule_score = max(rule_score, HIGH_RISK_EVENTS[event_type])
            indicators.append(f"High-risk event classification: {event_type}")

        if action in SUSPICIOUS_ACTIONS:
            rule_score = max(rule_score, SUSPICIOUS_ACTIONS[action])
            indicators.append(f"Suspicious action detected: {action}")

        if any(tok in resource for tok in SUSPICIOUS_RESOURCES):
            rule_score = max(rule_score, 0.78)
            indicators.append(f"Sensitive target resource accessed: {log.get('resource')}")

        if result in ("failure", "failed", "denied", "blocked", "error"):
            rule_score = max(rule_score, 0.55)
            indicators.append(f"Operation outcome was '{result}'")

        if prediction == -1:
            indicators.append(f"IsolationForest flagged feature vector as out-of-distribution (ML score {ml_score:.2f})")

        combined_score = round(float(np.clip(max(ml_score, rule_score * 0.9 + ml_score * 0.1), 0.0, 0.99)), 4)

        is_anomaly = combined_score >= settings.ANOMALY_THRESHOLD or prediction == -1 and combined_score >= 0.55

        if combined_score >= 0.88:
            severity = "critical"
        elif combined_score >= 0.72:
            severity = "high"
        elif combined_score >= 0.55:
            severity = "medium"
        else:
            severity = "low"

        alert_type = event_type if event_type in HIGH_RISK_EVENTS else (
            "sensitive_resource_access"
            if any(tok in resource for tok in SUSPICIOUS_RESOURCES)
            else "behavioral_anomaly"
        )

        title_map = {
            "privilege_escalation": f"Privilege escalation attempt from {source_ip}",
            "data_exfiltration": f"Potential data exfiltration via {log.get('resource', 'unknown')}",
            "malware_execution": f"Malware execution indicator from {source_ip}",
            "brute_force": f"Brute-force authentication burst from {source_ip}",
            "port_scan": f"Network reconnaissance / port scan from {source_ip}",
            "api_abuse": f"Anomalous API abuse targeting {log.get('resource', 'endpoint')}",
            "auth_failure": f"Repeated authentication failure from {source_ip}",
            "sensitive_resource_access": f"Sensitive resource probe on {log.get('resource', 'target')}",
            "behavioral_anomaly": f"Anomalous {event_type} activity from {source_ip}",
        }

        explanation = (
            "; ".join(indicators)
            if indicators
            else f"Baseline behavioral check passed for {event_type} on {log.get('resource', '')}."
        )

        return {
            "anomaly_score": combined_score,
            "ml_score": round(ml_score, 4),
            "is_anomaly": is_anomaly,
            "severity": severity,
            "alert_type": alert_type,
            "title": title_map.get(alert_type, f"Security anomaly from {source_ip}"),
            "explanation": explanation,
            "indicators": indicators,
        }


# Singleton detector instance
anomaly_detector = AnomalyDetector()
