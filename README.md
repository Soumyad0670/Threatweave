# ThreatWeave

## AI-Powered Security Log Intelligence Platform

ThreatWeave is a distributed, real-time security log intelligence system that ingests high-volume log streams, applies machine learning for anomaly detection, reconstructs attack paths, and delivers explainable alerts through a live dashboard.

This project demonstrates backend engineering, streaming systems, ML integration in production, and scalable architecture design.

---

# 1. Problem Statement

Modern infrastructure generates massive volumes of logs:

* Authentication logs
* API access logs
* System logs
* Network traffic logs
* Cloud audit logs

Security teams face:

* Log overload
* Delayed detection
* Lack of contextual attack visibility

ThreatWeave addresses these by transforming raw logs into structured intelligence and real-time threat alerts.

---

# 2. Core Objectives

The system must:

1. Ingest logs at scale
2. Detect anomalous behavior in real time
3. Reconstruct attack paths using graph modeling
4. Generate severity-based alerts
5. Provide human-readable threat explanations
6. Support horizontal scaling and fault tolerance

---

# 3. High-Level Architecture

```
Clients / Servers
        ↓
FastAPI Ingestion Layer
        ↓
Kafka Stream Buffer
        ↓
Consumer Workers
        ↓
Feature Engineering + ML Inference
        ↓
PostgreSQL + Neo4j + Redis
        ↓
Alert Engine
        ↓
WebSocket Dashboard
```

---

# 4. Technology Stack

## Backend

* FastAPI
* Pydantic
* Kafka
* PostgreSQL
* Neo4j
* Redis
* JWT Authentication

## AI / ML

* Scikit-learn (Isolation Forest)
* PyTorch / TensorFlow (Autoencoder / LSTM)
* Clustering (DBSCAN / KMeans)
* LLM API (optional for threat explanation)

## Frontend

* React 18
* Vite
* TypeScript
* React Router
* TailwindCSS
* Zustand
* Axios

## Infrastructure

* Docker
* Docker Compose
* Nginx
* GitHub Actions
* Prometheus + Grafana

---

# 5. Detailed Backend Project Structure

```
backend/
│
├── app/
│   ├── main.py                 # Application entrypoint
│   │
│   ├── core/                   # Core configuration
│   │   ├── config.py
│   │   ├── security.py
│   │   ├── logging_config.py
│   │   └── dependencies.py
│   │
│   ├── api/                    # API routes
│   │   ├── v1/
│   │   │   ├── auth.py
│   │   │   ├── logs.py
│   │   │   ├── alerts.py
│   │   │   ├── analytics.py
│   │   │   └── users.py
│   │   └── router.py
│   │
│   ├── schemas/                # Pydantic models
│   │   ├── user.py
│   │   ├── log.py
│   │   ├── alert.py
│   │   └── analytics.py
│   │
│   ├── models/                 # SQLAlchemy models
│   │   ├── user.py
│   │   ├── log.py
│   │   ├── alert.py
│   │   └── audit.py
│   │
│   ├── services/               # Business logic layer
│   │   ├── auth_service.py
│   │   ├── log_service.py
│   │   ├── alert_service.py
│   │   ├── analytics_service.py
│   │   └── graph_service.py
│   │
│   ├── db/                     # Database configuration
│   │   ├── session.py
│   │   ├── base.py
│   │   └── migrations/
│   │
│   ├── streaming/              # Kafka integration
│   │   ├── producer.py
│   │   ├── consumer.py
│   │   ├── topics.py
│   │   └── message_schema.py
│   │
│   ├── workers/                # Background processors
│   │   ├── log_processor.py
│   │   ├── anomaly_worker.py
│   │   └── graph_worker.py
│   │
│   ├── ml/                     # ML-related modules
│   │   ├── feature_engineering.py
│   │   ├── anomaly_model.py
│   │   ├── sequence_model.py
│   │   ├── clustering.py
│   │   ├── model_loader.py
│   │   └── training_pipeline.py
│   │
│   ├── websocket/              # Real-time broadcasting
│   │   ├── manager.py
│   │   └── routes.py
│   │
│   ├── utils/
│   │   ├── hash_utils.py
│   │   ├── time_utils.py
│   │   └── parsing_utils.py
│   │
│   └── tests/
│       ├── test_auth.py
│       ├── test_logs.py
│       ├── test_alerts.py
│       └── test_ml.py
│
├── docker/
│   ├── Dockerfile
│   ├── docker-compose.yml
│   └── nginx.conf
│
└── requirements.txt
```

---

# 6. Detailed Frontend Project Structure

```
frontend/
│
├── app/
│   ├── layout.tsx
│   ├── page.tsx
│   ├── login/
│   │   └── page.tsx
│   ├── dashboard/
│   │   ├── layout.tsx
│   │   ├── page.tsx
│   │   ├── alerts/
│   │   │   └── page.tsx
│   │   ├── logs/
│   │   │   └── page.tsx
│   │   ├── analytics/
│   │   │   └── page.tsx
│   │   └── graph/
│   │       └── page.tsx
│
├── components/
│   ├── ui/
│   ├── layout/
│   ├── alerts/
│   ├── charts/
│   └── graph/
│
├── features/
│   ├── auth/
│   ├── alerts/
│   ├── logs/
│   ├── analytics/
│   └── graph/
│
├── services/
│   ├── api.ts
│   ├── auth.service.ts
│   ├── alerts.service.ts
│   ├── logs.service.ts
│   └── websocket.service.ts
│
├── store/
│   ├── authStore.ts
│   ├── alertStore.ts
│   ├── logStore.ts
│   └── websocketStore.ts
│
├── hooks/
├── types/
├── utils/
├── styles/
└── middleware.ts
```

---

# 7. Data Flow

1. Client sends log via REST API
2. FastAPI validates and publishes to Kafka
3. Consumer worker parses and extracts features
4. ML model generates anomaly score
5. If threshold exceeded → Alert created
6. Alert stored in PostgreSQL
7. Graph relationships updated in Neo4j
8. WebSocket broadcasts alert to dashboard

---

# 8. ML Pipeline

## Training

* Collect baseline logs
* Preprocess and tokenize
* Feature engineering
* Train anomaly model
* Evaluate metrics
* Save model artifact

## Production

* Load trained model
* Real-time inference
* Store anomaly score
* Periodic retraining
* Maintain model versioning

---

# 9. Security Measures

* JWT-based authentication
* Role-based access control
* Rate limiting via Redis
* Log integrity hashing
* TLS for API communication
* Audit trail logging

---

# 10. Deployment Strategy

## Development

Docker Compose environment:

* FastAPI
* Kafka
* PostgreSQL
* Neo4j
* Redis

## Production

* Load balancer
* Multiple API replicas
* Kafka cluster
* ML service autoscaling
* Managed databases
* Monitoring stack

---

# 11. Non-Functional Requirements

* Alert latency < 5 seconds
* Horizontal scalability
* Fault tolerance
* Observability
* Multi-tenant support

---

# 12. Future Enhancements

* Kubernetes deployment
* Advanced transformer-based log modeling
* Threat intelligence feed integration
* Tenant-level isolation schemas
* Blue/Green model deployment

---

# 13. Learning Outcomes

This project demonstrates:

* Distributed system design
* Real-time streaming architecture
* ML integration in production
* Graph-based security modeling
* Secure backend engineering

---

# Local Development

The runnable frontend is in `frontend/` (React + Vite); the FastAPI app is in
`backend/`. Start the full Docker Compose stack with `docker compose up -d`,
then open `http://localhost:3000` and create an account. For local-only frontend
development, run `npm install` and `npm run dev` from `frontend/`.

The alert evidence panel includes source-quality samples and a descriptive
comparison between the most recent and preceding samples when both are available.
This comparison is not a statistical guarantee.

---

# License

MIT License

---

# Final Note

ThreatWeave is not a demo dashboard.
It is an architectural exercise in building a scalable, AI-powered security intelligence platform.

The real value lies in execution quality, not tool count.git 