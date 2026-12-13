from datetime import datetime, timedelta, timezone

import pytest

from app.services import reliability
from conftest import alert, authorization, log


def test_source_health_and_access_boundaries(client):
    now = datetime.now(timezone(timedelta(hours=5, minutes=30))).isoformat()
    first = log(client, "auth", "A", timestamp=now, raw_data={"stream_id": "s", "sequence": 1})
    copy = log(client, "auth", "A", timestamp=now, raw_data={"stream_id": "s", "sequence": 1})
    log(client, "auth", "B", timestamp=None, raw_data={"stream_id": "s", "sequence": 4})
    log(client, "auth", "C", timestamp="2000-01-01T00:00:00")
    log(client, "auth", "D", timestamp="2100-01-01T00:00:00")
    path = f"/api/v1/alerts/{alert(client, first, [copy, log(client)])}/reliability"
    client.headers.update(authorization(2))
    log(client, "auth", "A", result="failure")
    assert client.get(path).status_code == 404
    client.headers.update(authorization(1))
    report = client.get(path).json()
    assert report["unknown_sources"] == report["unknown_ids"] == report["identified_observations"] == 1
    row, = report["sources"]
    assert row["previous"] is None
    assert row["current"] == {
        "score": 0.2, "records": 5, "usable": 1, "duplicates": 1, "conflicts": 0,
        "missing_time": 1, "late": 1, "future": 1, "possible_gaps": 2,
    }


def test_conflicting_results_require_shared_identity(client):
    now = datetime.now(timezone.utc).isoformat()
    raw = {"correlation_id": "login-1"}
    first = log(client, "auth", "1", timestamp=now, raw_data=raw)
    log(client, "gateway", "2", result="failure", timestamp=now, raw_data=raw)
    log(client, "auth", "2", timestamp=now)
    log(client, "auth", "2", timestamp=now, result="failure")
    log(client, "auth", timestamp=now, result="failure")
    path = f"/api/v1/alerts/{alert(client, first)}/reliability"
    current = client.get(path).json()["sources"][0]["current"]
    assert current["conflicts"] == 3
    assert current["score"] == pytest.approx(0.25)
    assert current["possible_gaps"] is None


def test_history_moves_on_ingestion_and_legacy_records_remain_unknown(client, monkeypatch):
    monkeypatch.setattr(reliability, "SAMPLE_SIZE", 2)
    first = log(client, "auth", "a", timestamp=None)
    path = f"/api/v1/alerts/{alert(client, first)}/reliability"
    assert client.get(path).json()["sources"][0]["current"]["score"] == 0
    for i in range(2):
        log(client, "auth", str(i), timestamp=datetime.now(timezone.utc).isoformat())
    source = client.get(path).json()["sources"][0]
    assert source["previous"]["score"] == 0 and source["current"]["score"] == 1
    assert source["trend"] == {"direction": "improving", "score_delta": 1}
    legacy = alert(client, log(client))
    assert client.get(f"/api/v1/alerts/{legacy}/reliability").json()["sources"] == []


@pytest.mark.parametrize(
    ("current", "previous", "direction", "delta"),
    [(0.8, 0.6, "improving", 0.2), (0.4, 0.9, "declining", -0.5),
     (0.5, 0.5, "unchanged", 0), (0.5, None, "baseline", None)],
)
def test_source_quality_trend(current, previous, direction, delta):
    from app.services.reliability import quality_trend

    trend = quality_trend(current, previous)
    assert trend["direction"] == direction
    if delta is None:
        assert trend["score_delta"] is None
    else:
        assert trend["score_delta"] == pytest.approx(delta)
