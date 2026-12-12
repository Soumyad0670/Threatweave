"""
Graph Service - Neo4j Integration & Attack Path Reconstruction Engine
"""

from collections import defaultdict
from typing import Any, Dict, List, Optional
from sqlalchemy import desc
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models import Alert, Log


class GraphService:
    """Neo4j Graph Operations + SQL-backed Attack Path Graph Reconstruction"""

    def __init__(
        self,
        uri: str = settings.NEO4J_URI,
        username: str = settings.NEO4J_USERNAME,
        password: str = settings.NEO4J_PASSWORD,
    ):
        """Initialize Neo4j connection (gracefully optional)."""
        self.driver = None
        try:
            from neo4j import GraphDatabase

            self.driver = GraphDatabase.driver(uri, auth=(username, password))
        except Exception:
            self.driver = None

    def is_connected(self) -> bool:
        if not self.driver:
            return False
        try:
            self.driver.verify_connectivity()
            return True
        except Exception:
            return False

    def create_event_node(self, event_id: int, event_type: str, details: dict) -> bool:
        """Create an event node in Neo4j."""
        if not self.driver:
            return False
        with self.driver.session() as session:
            query = """
            CREATE (e:Event {id: $id, type: $type, timestamp: datetime(), details: $details})
            RETURN e
            """
            try:
                session.run(query, id=event_id, type=event_type, details=str(details))
                return True
            except Exception:
                return False

    def create_user_node(self, user_id: int, username: str) -> bool:
        """Create a user node in Neo4j."""
        if not self.driver:
            return False
        with self.driver.session() as session:
            query = """
            MERGE (u:User {id: $id, username: $username})
            RETURN u
            """
            try:
                session.run(query, id=user_id, username=username)
                return True
            except Exception:
                return False

    def create_relationship(self, user_id: int, event_id: int, relationship_type: str) -> bool:
        """Create relationship between user and event in Neo4j."""
        if not self.driver:
            return False
        safe_rel = "".join(ch for ch in relationship_type.upper() if ch.isalnum() or ch == "_") or "TRIGGERED"
        with self.driver.session() as session:
            query = f"""
            MATCH (u:User {{id: $user_id}})
            MATCH (e:Event {{id: $event_id}})
            CREATE (u)-[r:{safe_rel}]->(e)
            RETURN r
            """
            try:
                session.run(query, user_id=user_id, event_id=event_id)
                return True
            except Exception:
                return False

    def get_user_activity_path(self, user_id: int) -> List[Dict]:
        """Get attack path for a user from Neo4j."""
        if not self.driver:
            return []
        with self.driver.session() as session:
            query = """
            MATCH (u:User {id: $user_id})-[r]->(e:Event)
            RETURN u.username as user, type(r) as relationship, e.type as event_type, e.timestamp as timestamp
            ORDER BY e.timestamp DESC
            LIMIT 50
            """
            try:
                result = session.run(query, user_id=user_id)
                return [dict(record) for record in result]
            except Exception:
                return []

    def build_attack_graph(
        self,
        db: Session,
        source_ip_filter: Optional[str] = None,
        limit: int = 120,
    ) -> Dict[str, Any]:
        """
        Reconstruct interactive attack-path graph from ingested logs and alerts.
        Models: Source IP -> Event Type / Action -> Resource -> Alert (when anomalous).
        """
        log_query = db.query(Log)
        if source_ip_filter:
            log_query = log_query.filter(Log.source_ip == source_ip_filter)
        logs = log_query.order_by(desc(Log.timestamp), desc(Log.id)).limit(limit).all()

        log_ids = [log.id for log in logs]
        alerts_by_log: Dict[int, List[Alert]] = defaultdict(list)
        if log_ids:
            alerts = db.query(Alert).filter(Alert.log_id.in_(log_ids)).all()
            for alert in alerts:
                alerts_by_log[alert.log_id].append(alert)

        nodes: Dict[str, Dict[str, Any]] = {}
        edges: Dict[str, Dict[str, Any]] = {}
        chains_by_ip: Dict[str, List[Dict[str, Any]]] = defaultdict(list)

        def ensure_node(node_id: str, label: str, node_type: str, risk_score: float, metadata: dict):
            if node_id not in nodes:
                nodes[node_id] = {
                    "id": node_id,
                    "label": label,
                    "node_type": node_type,
                    "risk_score": round(risk_score, 3),
                    "event_count": 1,
                    "metadata": metadata,
                }
            else:
                nodes[node_id]["event_count"] += 1
                nodes[node_id]["risk_score"] = round(max(nodes[node_id]["risk_score"], risk_score), 3)

        def add_edge(source: str, target: str, relationship: str, severity: Optional[str] = None):
            edge_id = f"{source}->{relationship}->{target}"
            if edge_id not in edges:
                edges[edge_id] = {
                    "id": edge_id,
                    "source": source,
                    "target": target,
                    "relationship": relationship,
                    "severity": severity,
                    "count": 1,
                }
            else:
                edges[edge_id]["count"] += 1
                if severity == "critical":
                    edges[edge_id]["severity"] = "critical"

        for log in logs:
            score = float(log.anomaly_score or 0.0)
            ip_id = f"ip:{log.source_ip}"
            res_id = f"res:{log.resource}"

            ensure_node(
                ip_id,
                log.source_ip,
                "ip",
                score,
                {"ip": log.source_ip},
            )
            ensure_node(
                res_id,
                log.resource,
                "resource",
                score,
                {"resource": log.resource},
            )

            log_alerts = alerts_by_log.get(log.id, [])
            top_severity = log_alerts[0].severity if log_alerts else ("high" if score >= 0.7 else None)

            add_edge(ip_id, res_id, f"{log.event_type}:{log.action}", severity=top_severity)

            for alert in log_alerts:
                alert_id = f"alert:{alert.id}"
                ensure_node(
                    alert_id,
                    alert.title,
                    "alert",
                    float(alert.anomaly_score or score),
                    {
                        "alert_id": alert.id,
                        "severity": alert.severity,
                        "alert_type": alert.alert_type,
                        "is_resolved": alert.is_resolved,
                    },
                )
                add_edge(res_id, alert_id, f"TRIGGERED_{alert.severity.upper()}", severity=alert.severity)

            chains_by_ip[log.source_ip].append(
                {
                    "log_id": log.id,
                    "timestamp": log.timestamp.isoformat() if log.timestamp else None,
                    "event_type": log.event_type,
                    "action": log.action,
                    "resource": log.resource,
                    "result": log.result,
                    "anomaly_score": round(score, 3),
                    "alerts": [
                        {
                            "id": a.id,
                            "severity": a.severity,
                            "title": a.title,
                            "is_resolved": a.is_resolved,
                        }
                        for a in log_alerts
                    ],
                }
            )

        attack_chains = []
        for ip, steps in chains_by_ip.items():
            ordered = sorted(steps, key=lambda s: s["timestamp"] or "")
            max_risk = max((s["anomaly_score"] for s in ordered), default=0.0)
            alert_count = sum(len(s["alerts"]) for s in ordered)
            attack_chains.append(
                {
                    "source_ip": ip,
                    "max_risk": round(max_risk, 3),
                    "event_count": len(ordered),
                    "alert_count": alert_count,
                    "steps": ordered,
                }
            )
        attack_chains.sort(key=lambda c: (c["max_risk"], c["alert_count"]), reverse=True)

        return {
            "nodes": list(nodes.values()),
            "edges": list(edges.values()),
            "attack_chains": attack_chains,
            "neo4j_connected": self.is_connected(),
        }

    def close(self):
        """Close Neo4j connection."""
        if self.driver:
            self.driver.close()
