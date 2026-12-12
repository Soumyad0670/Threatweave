"""
Integration tests for ThreatWeave API, ML anomaly pipeline, and Attack Graph.
"""

import os
import sys
import tempfile

# Use an isolated temporary SQLite DB and model path for tests
_tmp_dir = tempfile.mkdtemp(prefix="threatweave_test_")
os.environ["DATABASE_URL"] = f"sqlite:///{os.path.join(_tmp_dir, 'test.db')}"
os.environ["ML_MODEL_PATH"] = os.path.join(_tmp_dir, "test_model.pkl")
os.environ["DISABLE_DEMO_SEED"] = "false"

from fastapi.testclient import TestClient  # noqa: E402
from app.main import app  # noqa: E402


def get_client_and_token():
    client = TestClient(app)
    with client:
        resp = client.post(
            "/api/v1/auth/login",
            json={"username": "admin", "password": "password123"},
        )
        assert resp.status_code == 200, resp.text
        token = resp.json()["access_token"]
        return client, {"Authorization": f"Bearer {token}"}


def test_health_and_seeded_auth():
    with TestClient(app) as client:
        health = client.get("/health")
        assert health.status_code == 200
        assert health.json()["status"] == "healthy"

        # Default demo credentials must work out of the box
        login = client.post(
            "/api/v1/auth/login",
            json={"username": "admin", "password": "password123"},
        )
        assert login.status_code == 200
        token = login.json()["access_token"]

        me = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
        assert me.status_code == 200
        assert me.json()["username"] == "admin"


def test_register_duplicate_protection():
    with TestClient(app) as client:
        reg = client.post(
            "/api/v1/auth/register",
            json={
                "username": "operator_new",
                "email": "operator_new@threatweave.io",
                "password": "securepass123",
                "full_name": "New Operator",
            },
        )
        assert reg.status_code == 200
        assert reg.json()["username"] == "operator_new"

        dup = client.post(
            "/api/v1/auth/register",
            json={
                "username": "another_name",
                "email": "operator_new@threatweave.io",
                "password": "securepass123",
                "full_name": "Dup Email",
            },
        )
        assert dup.status_code == 400


def test_log_ingestion_ml_alert_and_graph():
    with TestClient(app) as client:
        login = client.post(
            "/api/v1/auth/login",
            json={"username": "admin", "password": "password123"},
        )
        headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

        # 1. Normal log should have low anomaly score and integrity hash
        normal = client.post(
            "/api/v1/logs",
            headers=headers,
            json={
                "source_ip": "10.0.8.50",
                "event_type": "access",
                "resource": "/api/reports",
                "action": "read",
                "result": "success",
            },
        )
        assert normal.status_code == 200
        normal_data = normal.json()
        assert normal_data["integrity_hash"]
        assert len(normal_data["integrity_hash"]) == 64

        # 2. Malicious log should trigger high anomaly score & automatic alert
        attack = client.post(
            "/api/v1/logs",
            headers=headers,
            json={
                "source_ip": "203.0.113.99",
                "event_type": "data_exfiltration",
                "resource": "/api/keys",
                "action": "exfiltrate",
                "result": "success",
            },
        )
        assert attack.status_code == 200
        attack_data = attack.json()
        assert attack_data["anomaly_score"] >= 0.7

        alerts = client.get("/api/v1/alerts", headers=headers)
        assert alerts.status_code == 200
        matching = [a for a in alerts.json() if a["log_id"] == attack_data["id"]]
        assert len(matching) == 1
        assert matching[0]["severity"] in ("high", "critical")
        assert "metadata" in matching[0]

        # 3. Resolve alert and verify stats include unresolved_alerts
        alert_id = matching[0]["id"]
        res = client.patch(f"/api/v1/alerts/{alert_id}/resolve", headers=headers)
        assert res.status_code == 200
        assert res.json()["is_resolved"] is True

        stats = client.get("/api/v1/alerts/stats/summary", headers=headers)
        assert stats.status_code == 200
        assert "unresolved_alerts" in stats.json()

        # 4. Simulate endpoint & Attack Graph reconstruction
        sim = client.post(
            "/api/v1/logs/simulate",
            headers=headers,
            json={"scenario": "brute_force", "source_ip": "192.0.2.44"},
        )
        assert sim.status_code == 200
        assert sim.json()["logs_created"] == 3
        assert sim.json()["alerts_triggered"] >= 1

        graph = client.get("/api/v1/graph/attack-paths", headers=headers)
        assert graph.status_code == 200
        g_data = graph.json()
        assert len(g_data["nodes"]) > 0
        assert len(g_data["edges"]) > 0
        assert any(c["source_ip"] == "192.0.2.44" for c in g_data["attack_chains"])

        # 5. Analytics & ML status/retrain
        summary = client.get("/api/v1/analytics/dashboard/summary", headers=headers)
        assert summary.status_code == 200
        assert "alert_trends" in summary.json()

        ml_status = client.get("/api/v1/ml/status", headers=headers)
        assert ml_status.status_code == 200
        assert ml_status.json()["is_trained"] is True

        retrain = client.post("/api/v1/ml/retrain", headers=headers)
        assert retrain.status_code == 200
        assert retrain.json()["is_trained"] is True
