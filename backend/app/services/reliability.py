"""Quality of recent archived records. Each sample is ordered by ingestion ID."""
from collections import defaultdict
from datetime import timedelta

from sqlalchemy import func

from app.models import Log, LogOrigin
from app.services.evidence import evidence_links, owned_alert

SAMPLE_SIZE = 100
MAX_DELAY = timedelta(minutes=15)


def metadata(row):
    return row.raw_data if isinstance(row.raw_data, dict) else {}


def shared_event(row):
    # A producer can explicitly identify the same operation across different feeds.
    correlation = metadata(row).get("correlation_id")
    if isinstance(correlation, str) and correlation.strip():
        return (correlation, row.event_type, row.action, row.resource)
    return None


def sample_quality(rows, conflicting_events):
    seen = set()
    outcomes = defaultdict(set)
    streams = defaultdict(set)
    missing_time = late = future = duplicates = conflicts = usable = 0
    for row in rows:
        if row.event_id:
            outcomes[row.event_id].add(row.result)
        stream = metadata(row).get("stream_id")
        sequence = metadata(row).get("sequence")
        if isinstance(stream, str) and stream.strip() and type(sequence) is int and 0 <= sequence < 2**53:
            streams[stream].add(sequence)

    for row in rows:
        copy = bool(row.event_id and row.event_id in seen)
        if row.event_id:
            seen.add(row.event_id)
        conflict = shared_event(row) in conflicting_events or len(outcomes[row.event_id]) > 1
        missing = row.timestamp is None or row.created_at is None
        delayed = not missing and row.created_at - row.timestamp > MAX_DELAY
        ahead = not missing and row.timestamp - row.created_at > MAX_DELAY
        duplicates += copy
        conflicts += conflict
        missing_time += missing
        late += delayed
        future += ahead
        usable += not any((copy, conflict, missing, delayed, ahead))

    ranges = [values for values in streams.values() if len(values) >= 2]
    gaps = sum(max(values) - min(values) + 1 - len(values) for values in ranges)
    return {
        "records": len(rows), "usable": usable, "score": usable / len(rows),
        "duplicates": duplicates, "conflicts": conflicts, "missing_time": missing_time,
        "late": late, "future": future, "possible_gaps": gaps if ranges else None,
    }


def summarize_window(samples):
    outcomes = defaultdict(set)
    contributors = defaultdict(set)
    for source, rows in samples.items():
        for row in rows:
            key = shared_event(row)
            if key:
                outcomes[key].add(row.result)
                contributors[key].add(source)
    disagreements = {key for key, results in outcomes.items()
                     if len(results) > 1 and len(contributors[key]) > 1}
    return {source: sample_quality(rows, disagreements) for source, rows in samples.items() if rows}


def quality_trend(current, previous):
    if previous is None:
        return {"direction": "baseline", "score_delta": None}
    delta = current - previous
    direction = "improving" if delta > 0 else "declining" if delta < 0 else "unchanged"
    return {"direction": direction, "score_delta": delta}


def source_history(db, user_id):
    # Rank narrow rows first so only the most recent samples load their raw payloads.
    numbered = db.query(
        Log.id.label("log_id"), LogOrigin.source, LogOrigin.event_id,
        func.row_number().over(partition_by=LogOrigin.source, order_by=Log.id.desc()).label("position")
    ).join(LogOrigin, LogOrigin.log_id == Log.id).filter(Log.user_id == user_id).subquery()
    rows = db.query(
        numbered.c.source, numbered.c.event_id, numbered.c.position, Log.result, Log.event_type,
        Log.action, Log.resource, Log.timestamp, Log.created_at, Log.raw_data
    ).join(numbered, numbered.c.log_id == Log.id).filter(
        numbered.c.position <= 2 * SAMPLE_SIZE
    ).order_by(numbered.c.source, numbered.c.position.desc())

    recent = defaultdict(list)
    prior = defaultdict(list)
    for row in rows:
        window = recent if row.position <= SAMPLE_SIZE else prior
        window[row.source].append(row)
    current = summarize_window(recent)
    previous = summarize_window(prior)
    history = {}
    for source, values in current.items():
        prior_values = previous.get(source)
        history[source] = {
            "current": values,
            "previous": prior_values,
            "trend": quality_trend(
                values["score"], prior_values["score"] if prior_values else None
            ),
        }
    return history


def alert_reliability(db, alert_id, user_id):
    owned_alert(db, alert_id, user_id)
    links = evidence_links()
    rows = db.query(LogOrigin.source, LogOrigin.event_id, Log.id).select_from(Log).join(
        links, links.c.log_id == Log.id
    ).outerjoin(LogOrigin).filter(Log.user_id == user_id, links.c.alert_id == alert_id).all()
    named = {row.source for row in rows if row.source}
    history = source_history(db, user_id) if named else {}
    return {
        "sample_size": SAMPLE_SIZE,
        "delay_minutes": int(MAX_DELAY.total_seconds() // 60),
        "unknown_sources": sum(row.source is None for row in rows),
        "unknown_ids": sum(row.event_id is None for row in rows),
        "identified_observations": len({(row.source, row.event_id) for row in rows if row.event_id}),
        "sources": [{"source": name, **history[name]} for name in sorted(named) if name in history],
    }
