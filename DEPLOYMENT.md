# ThreatWeave - Deployment Guide

## Overview

ThreatWeave includes a FastAPI backend, a React/Vite frontend, PostgreSQL, Neo4j, Kafka, Redis, and an Nginx reverse proxy.

---

## Quick Start - Local Development

### Prerequisites

- Docker and Docker Compose installed
- Git
- Node.js 18+ (for frontend development without Docker)
- Python 3.11+ (for backend development without Docker)

### 1. Clone and Setup

```bash
git clone https://github.com/ACE713-eng/Sentinel-ai.git
cd Sentinel-ai
```

### 2. Start Full Stack with Docker Compose

```bash
docker compose up -d
```

This starts:
- **Backend**: http://localhost:8000 (FastAPI)
- **Frontend**: http://localhost:3000 (React/Vite)
- **PostgreSQL**: localhost:5432
- **Redis**: localhost:6379
- **Neo4j**: http://localhost:7474 (browser), bolt://localhost:7687
- **Kafka**: localhost:29092 (host port)
- **Nginx**: http://localhost:80

### 3. Access the Application

- Dashboard: http://localhost:3000
- API Docs: http://localhost:8000/docs
- Neo4j Browser: http://localhost:7474
- Create an account from the frontend login page before signing in.

### 4. Check Service Status

```bash
docker compose ps
```

### 5. Stop Services

```bash
docker compose down
```

To remove all data:
```bash
docker compose down -v
```

---

## Backend Deployment

### Local Development

```bash
cd backend

# Install dependencies
pip install -r requirements.txt

# Set environment variables
export DATABASE_URL="postgresql://user:password@localhost:5432/threatweave"
export REDIS_URL="redis://localhost:6379/0"
export KAFKA_BOOTSTRAP_SERVERS="localhost:9092"

# Run application
uvicorn app.main:app --reload --port 8000
```

### Start the backend with its Compose dependencies

```bash
docker compose up -d api
```

### API Endpoints

#### Authentication
- `POST /api/v1/auth/register` - Register new user
- `POST /api/v1/auth/login` - Login user
- `GET /api/v1/auth/me` - Get current user

#### Logs
- `POST /api/v1/logs` - Create log
- `GET /api/v1/logs` - Get logs with pagination
- `GET /api/v1/logs/by-ip/{source_ip}` - Logs by IP
- `GET /api/v1/logs/count/total` - Total log count

#### Alerts
- `POST /api/v1/alerts` - Create alert
- `GET /api/v1/alerts` - Get alerts
- `GET /api/v1/alerts/critical` - Critical alerts
- `PATCH /api/v1/alerts/{id}/resolve` - Resolve alert

#### Analytics
- `GET /api/v1/analytics/dashboard/summary` - Dashboard data
- `GET /api/v1/analytics/logs/stats` - Log statistics
- `GET /api/v1/analytics/alerts/by-severity` - Alert distribution

#### WebSocket
- `WS /ws/alerts` - Real-time alert stream
- `WS /ws/logs` - Real-time log stream

---

## Frontend Deployment

### Local Development

```bash
cd frontend

# Install dependencies
npm install

# Run development server (Vite)
npm run dev

# Type-check and create production assets
npm run build
```

Open http://localhost:3000. The Vite server proxies `/api` requests to the local API if `VITE_API_URL` is unset.

### Environment Variables

Create `.env.local` in frontend:

```bash
VITE_API_URL=http://localhost:8000/api/v1
```

---

## Database Setup

### PostgreSQL

Connect and create tables:

```bash
psql -h localhost -U threatweave -d threatweave

-- Tables are created automatically on first run
-- Migration will be handled by SQLAlchemy
```

### Neo4j

Access at http://localhost:7474
- Username: `neo4j`
- Password: `password`

### Redis

Test connection:

```bash
redis-cli ping
# PONG
```

---

## Kafka Setup

### Create Topics

```bash
# Connect to Kafka container
docker exec -it threatweave-kafka bash

# Create security logs topic
kafka-topics --create --topic security_logs --bootstrap-server kafka:9092 --partitions 3 --replication-factor 1

# Create alerts topic
kafka-topics --create --topic security_alerts --bootstrap-server kafka:9092 --partitions 3 --replication-factor 1

# List topics
kafka-topics --list --bootstrap-server kafka:9092
```

---

## GitHub Actions CI/CD Pipeline

The `.github/workflows/ci-cd.yml` file handles:

1. **Backend Tests**: Runs pytest on every push
2. **Frontend Build**: Builds Next.js on every push
3. **Docker Build**: Builds and pushes images (main/develop)
4. **Deployment**: Deploys to staging (develop) and production (main)

### Setup GitHub Secrets

Add to your GitHub repository settings:

```
DEPLOY_KEY      - SSH private key for deployment
DEPLOY_HOST     - Deployment server hostname
DEPLOY_USER     - SSH user for deployment
```

### Trigger Workflow

Push to `main` or `develop` branch:

```bash
git add .
git commit -m "feat: new feature"
git push origin main
```

---

## Cloud Deployment Options

### Option 1: AWS

#### EC2 Instance

```bash
# SSH into instance
ssh -i key.pem ec2-user@your-instance

# Install Docker
sudo yum install docker -y
sudo systemctl start docker

# Clone and run
git clone https://github.com/ACE713-eng/Sentinel-ai.git
cd Sentinel-ai
docker compose up -d
```

#### RDS for PostgreSQL

Update `DATABASE_URL`:
```
postgresql://user:password@your-rds-endpoint:5432/threatweave
```

#### ElastiCache for Redis

Update `REDIS_URL`:
```
redis://your-elasticache-endpoint:6379/0
```

### Option 2: Google Cloud

#### Cloud Run (Serverless)

```bash
# Build and push to Google Container Registry
gcloud builds submit --tag gcr.io/your-project/threatweave-backend

# Deploy
gcloud run deploy threatweave \
  --image gcr.io/your-project/threatweave-backend \
  --platform managed \
  --region us-central1
```

#### Cloud SQL

Create PostgreSQL instance and update `DATABASE_URL`

### Option 3: Kubernetes (GKE, EKS, AKS)

```bash
# Create cluster
kubectl create cluster

# Deploy using helm or kubectl manifests
# (Create k8s manifests in k8s/ directory)
```

---

## Monitoring & Logging

### Health Checks

```bash
# Backend health
curl http://localhost:8000/health

# Response: {"status": "healthy", "service": "threatweave"}
```

### Logs

```bash
# Backend logs
docker compose logs -f backend

# Frontend logs
docker compose logs -f frontend

# All services
docker compose logs -f
```

### Prometheus Metrics

Configure Prometheus to scrape `/metrics` endpoint (to be implemented)

---

## Security Checklist

- [ ] Change default JWT_SECRET_KEY
- [ ] Change default database passwords
- [ ] Enable HTTPS with SSL certificates
- [ ] Set CORS_ORIGINS to your domain
- [ ] Enable rate limiting in production
- [ ] Use environment variables for secrets
- [ ] Set DEBUG=False in production
- [ ] Enable database backups
- [ ] Configure firewall rules
- [ ] Enable audit logging

---

## Troubleshooting

### Backend Won't Start

```bash
# Check logs
docker compose logs backend

# Check database connection
docker compose exec postgres psql -U threatweave -d threatweave -c "SELECT 1"

# Restart
docker compose restart backend
```

### Frontend Build Issues

```bash
# Clear cache and reinstall
cd frontend
rm -rf node_modules
npm install
npm run build
```

### Database Connection Issues

```bash
# Test PostgreSQL
psql -h localhost -U threatweave -d threatweave

# Test Redis
redis-cli ping

# Test Neo4j
cypher-shell -a bolt://localhost:7687 -u neo4j -p password "RETURN 1"
```

---

## Performance Tuning

### PostgreSQL

```sql
-- Increase connections
ALTER SYSTEM SET max_connections = 200;
SELECT pg_reload_conf();
```

### Redis

```bash
# Monitor commands
redis-cli MONITOR

# Clear cache if needed
redis-cli FLUSHALL
```

### Kafka

Increase partitions for high throughput:
```bash
kafka-topics --alter --topic security_logs --partitions 10 --bootstrap-server kafka:9092
```

---

## Backup & Recovery

### PostgreSQL Backup

```bash
docker compose exec postgres pg_dump -U threatweave threatweave > backup.sql

# Restore
docker compose exec -T postgres psql -U threatweave threatweave < backup.sql
```

### Neo4j Backup

```bash
docker compose exec neo4j bin/neo4j-admin dump --database neo4j --to /tmp/neo4j-backup
docker cp threatweave-neo4j:/tmp/neo4j-backup ./
```

---

## Support & Documentation

- **API Documentation**: http://localhost:8000/docs
- **GitHub**: https://github.com/ACE713-eng/Sentinel-ai
- **Issues**: https://github.com/ACE713-eng/Sentinel-ai/issues

---

## License

MIT License - See LICENSE file for details
