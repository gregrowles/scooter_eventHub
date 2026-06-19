# EventHub Operational Guide & Deployment Cookbook

**Production operational procedures, monitoring, troubleshooting, and deployment playbooks.**

---

## Table of Contents

1. [System Architecture Overview](#system-architecture-overview)
2. [Pre-Deployment Checklist](#pre-deployment-checklist)
3. [Deployment Playbooks](#deployment-playbooks)
4. [Configuration Management](#configuration-management)
5. [Monitoring & Observability](#monitoring--observability)
6. [Performance Tuning](#performance-tuning)
7. [Troubleshooting Guide](#troubleshooting-guide)
8. [Runbooks](#runbooks)
9. [Scaling Guidelines](#scaling-guidelines)
10. [Disaster Recovery](#disaster-recovery)

---

## System Architecture Overview

### Component Interaction

```
┌──────────────────────────────────────────────────────────────┐
│                    Client Applications                       │
│  (Browser, Mobile, Desktop, Backend)                         │
└────────────────────┬─────────────────────────────────────────┘
                     │ WebSocket/HTTP
                     ↓
┌──────────────────────────────────────────────────────────────┐
│              EventHub Gateway (Load Balancer)                │
│  - SSL Termination                                           │
│  - Session Stickiness                                        │
│  - Rate Limiting                                             │
└──────────────────────┬───────────────────────────────────────┘
                       │
        ┌──────────────┼──────────────┐
        ↓              ↓              ↓
    ┌────────┐   ┌────────┐   ┌────────┐
    │EventHub│   │EventHub│   │EventHub│
    │Node 1  │   │Node 2  │   │Node 3  │
    └────┬───┘   └────┬───┘   └────┬───┘
         │            │            │
         └────────────┼────────────┘
                      ↓
        ┌──────────────────────────┐
        │  Redis Pub/Sub Cluster   │
        │  (Message Distribution)  │
        └──────────────┬───────────┘
                      ↓
        ┌──────────────────────────┐
        │  Persistent Storage      │
        │  (PostgreSQL/MongoDB)    │
        └──────────────────────────┘
```

### Data Flow for Presence Update

```
1. Client Updates Context/Metadata
   ↓
2. EventHub Node Receives Update
   ├─ Validates
   ├─ Updates in-memory store
   ├─ Calculates context identity
   └─ Persists to storage
   ↓
3. Broadcast via Redis Pub/Sub
   ├─ All nodes receive update
   └─ Each node notifies connected clients
   ↓
4. Clients Update UI
   └─ Display presence, metadata, etc.
```

---

## Pre-Deployment Checklist

### Infrastructure Requirements

- [ ] Load balancer configured for WebSocket support
- [ ] Sticky sessions enabled (based on session cookie or IP)
- [ ] SSL/TLS certificates installed and valid
- [ ] Redis cluster deployed and tested
- [ ] Database (PostgreSQL/MongoDB) deployed
- [ ] Monitoring infrastructure (Prometheus, Grafana, etc.)
- [ ] Logging infrastructure (ELK, Splunk, etc.)
- [ ] Backup systems configured
- [ ] Network security groups/firewalls configured
- [ ] DNS records configured

### Application Requirements

- [ ] Configuration files prepared for all environments
- [ ] Environment variables documented
- [ ] Secrets management system set up (Vault, AWS Secrets Manager, etc.)
- [ ] Authentication providers configured
- [ ] API endpoints documented
- [ ] WebSocket URL configured
- [ ] CORS policies configured
- [ ] Rate limiting configured

### Testing Requirements

- [ ] Unit tests passing (>90% coverage)
- [ ] Integration tests passing
- [ ] Load tests completed (target throughput verified)
- [ ] Failover tests completed
- [ ] Security tests completed
- [ ] Penetration testing (if required)
- [ ] Performance benchmarks documented

### Documentation Requirements

- [ ] Operations runbook created
- [ ] Configuration guide created
- [ ] Troubleshooting guide created
- [ ] Disaster recovery procedures documented
- [ ] Escalation procedures documented
- [ ] Team training completed

---

## Deployment Playbooks

### Playbook 1: Single-Server Deployment (Development)

**Timeline**: 15-30 minutes  
**Downtime**: 0 minutes (new deployment)  
**Rollback**: Delete server

```bash
#!/bin/bash
# deploy-dev.sh

set -e

echo "=== EventHub Development Deployment ==="

# 1. Prepare environment
export NODE_ENV=development
export EVENTHUB_PORT=8080
export JWT_SECRET=$(openssl rand -base64 32)
export REDIS_URL=redis://localhost:6379

# 2. Install dependencies
npm ci

# 3. Build
npm run build

# 4. Run migrations
npm run migrate

# 5. Start server
npm start &
SERVER_PID=$!

# 6. Health check
sleep 5
curl -f http://localhost:8080/health || (kill $SERVER_PID && exit 1)

echo "✅ EventHub development server running on port 8080"
echo "   PID: $SERVER_PID"
```

### Playbook 2: Docker Compose Deployment (Staging)

**Timeline**: 3-5 minutes  
**Downtime**: 0 minutes  
**Rollback**: Docker-compose down && docker-compose up -d

```yaml
# docker-compose.yml
version: '3.8'

services:
  # PostgreSQL for persistence
  postgres:
    image: postgres:15-alpine
    environment:
      POSTGRES_DB: eventhub
      POSTGRES_USER: eventhub
      POSTGRES_PASSWORD: ${DB_PASSWORD}
    volumes:
      - postgres_data:/var/lib/postgresql/data
    ports:
      - "5432:5432"
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U eventhub"]
      interval: 10s
      timeout: 5s
      retries: 5

  # Redis for pub/sub and caching
  redis:
    image: redis:7-alpine
    command: redis-server --appendonly yes --requirepass ${REDIS_PASSWORD}
    volumes:
      - redis_data:/data
    ports:
      - "6379:6379"
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 10s
      timeout: 5s
      retries: 5

  # EventHub application
  eventhub:
    build: .
    environment:
      NODE_ENV: staging
      EVENTHUB_PORT: 8080
      JWT_SECRET: ${JWT_SECRET}
      DATABASE_URL: postgresql://eventhub:${DB_PASSWORD}@postgres:5432/eventhub
      REDIS_URL: redis://:${REDIS_PASSWORD}@redis:6379
    ports:
      - "8080:8080"
    depends_on:
      postgres:
        condition: service_healthy
      redis:
        condition: service_healthy
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:8080/health"]
      interval: 30s
      timeout: 10s
      retries: 3
    restart: on-failure:3

  # Nginx reverse proxy
  nginx:
    image: nginx:alpine
    volumes:
      - ./nginx.conf:/etc/nginx/nginx.conf:ro
      - ./ssl/:/etc/nginx/ssl/:ro
    ports:
      - "443:443"
      - "80:80"
    depends_on:
      - eventhub
    healthcheck:
      test: ["CMD", "wget", "--spider", "http://localhost/health"]
      interval: 30s
      timeout: 10s
      retries: 3

volumes:
  postgres_data:
  redis_data:

# Deployment command:
# docker-compose pull && docker-compose up -d
```

### Playbook 3: Kubernetes Blue-Green Deployment

**Timeline**: 5-10 minutes  
**Downtime**: 0 minutes  
**Rollback**: kubectl set image deployment/eventhub-blue eventhub=eventhub:previous-version

```bash
#!/bin/bash
# deploy-kubernetes-blue-green.sh

set -e

NAMESPACE="eventhub"
BLUE_DEPLOYMENT="eventhub-blue"
GREEN_DEPLOYMENT="eventhub-green"
SERVICE="eventhub-service"
NEW_IMAGE="eventhub:v1.2.3"

echo "=== Blue-Green Deployment to Kubernetes ==="

# 1. Determine which is current (blue or green)
CURRENT=$(kubectl -n $NAMESPACE get service $SERVICE -o jsonpath='{.spec.selector.app}')
NEXT=$([[ "$CURRENT" == "$BLUE_DEPLOYMENT" ]] && echo "$GREEN_DEPLOYMENT" || echo "$BLUE_DEPLOYMENT")

echo "Current deployment: $CURRENT"
echo "Next deployment: $NEXT"

# 2. Update image on next deployment
echo "Updating $NEXT to $NEW_IMAGE..."
kubectl -n $NAMESPACE set image deployment/$NEXT eventhub=$NEW_IMAGE --record

# 3. Wait for rollout to complete
echo "Waiting for $NEXT to be ready..."
kubectl -n $NAMESPACE rollout status deployment/$NEXT --timeout=5m

# 4. Run health checks on new deployment
echo "Running health checks..."
POD=$(kubectl -n $NAMESPACE get pod -l app=$NEXT -o jsonpath='{.items[0].metadata.name}')
kubectl -n $NAMESPACE exec $POD -- curl -f http://localhost:8080/health

# 5. Switch traffic to new deployment
echo "Switching traffic to $NEXT..."
kubectl -n $NAMESPACE patch service $SERVICE -p '{"spec":{"selector":{"app":"'$NEXT'"}}}'

# 6. Verify traffic is flowing
sleep 5
kubectl -n $NAMESPACE get endpoints $SERVICE

echo "✅ Deployment successful!"
echo "   Traffic now routed to: $NEXT"
echo "   Previous deployment: $CURRENT (still running)"
echo "   To rollback: kubectl -n $NAMESPACE patch service $SERVICE -p '{\"spec\":{\"selector\":{\"app\":\"$CURRENT\"}}}'"
```

### Playbook 4: Canary Deployment (Production)

**Timeline**: 15-30 minutes  
**Downtime**: 0 minutes  
**Rollback**: Adjust traffic weights back to 0% for canary

```bash
#!/bin/bash
# deploy-production-canary.sh

set -e

NAMESPACE="eventhub"
SERVICE="eventhub-service"
STABLE_DEPLOYMENT="eventhub-stable"
CANARY_DEPLOYMENT="eventhub-canary"
NEW_IMAGE="eventhub:v1.2.3"
CANARY_PERCENTAGE=5  # Start with 5% traffic

echo "=== Canary Deployment to Production ==="

# 1. Update canary deployment
echo "Updating canary deployment to $NEW_IMAGE..."
kubectl -n $NAMESPACE set image deployment/$CANARY_DEPLOYMENT eventhub=$NEW_IMAGE --record

# 2. Wait for canary to be ready
echo "Waiting for canary deployment to be ready..."
kubectl -n $NAMESPACE rollout status deployment/$CANARY_DEPLOYMENT --timeout=5m

# 3. Set canary traffic weight
echo "Routing $CANARY_PERCENTAGE% traffic to canary..."
kubectl -n $NAMESPACE patch virtualservice $SERVICE --type merge \
  -p '{"spec":{"hosts":[{"name":"eventhub","http":[{"match":[{"uri":{"prefix":"/"}}],"route":[{"destination":{"host":"'$STABLE_DEPLOYMENT'"},"weight":'$((100-CANARY_PERCENTAGE))'},{"destination":{"host":"'$CANARY_DEPLOYMENT'"},"weight":'$CANARY_PERCENTAGE'}]}]}]}}' 

# 4. Monitor canary metrics
echo "Monitoring canary metrics for 5 minutes..."
for i in {1..30}; do
  echo "  Checking metrics... ($((i*10)) seconds)"
  
  # Check error rates
  CANARY_ERRORS=$(kubectl -n $NAMESPACE logs -l app=$CANARY_DEPLOYMENT --since=10s | grep "ERROR" | wc -l)
  STABLE_ERRORS=$(kubectl -n $NAMESPACE logs -l app=$STABLE_DEPLOYMENT --since=10s | grep "ERROR" | wc -l)
  
  if [[ $CANARY_ERRORS -gt $((STABLE_ERRORS * 2)) ]]; then
    echo "❌ Canary has elevated error rate! Rolling back..."
    kubectl -n $NAMESPACE patch virtualservice $SERVICE --type merge \
      -p '{"spec":{"hosts":[{"name":"eventhub","http":[{"match":[{"uri":{"prefix":"/"}}],"route":[{"destination":{"host":"'$STABLE_DEPLOYMENT'"},"weight":100}]}]}]}}' 
    exit 1
  fi
  
  sleep 10
done

# 5. Increase to 25%
echo "Increasing traffic to canary: 25%..."
kubectl -n $NAMESPACE patch virtualservice $SERVICE --type merge \
  -p '{"spec":{"hosts":[{"name":"eventhub","http":[{"match":[{"uri":{"prefix":"/"}}],"route":[{"destination":{"host":"'$STABLE_DEPLOYMENT'"},"weight":75},{"destination":{"host":"'$CANARY_DEPLOYMENT'"},"weight":25}]}]}]}}' 
sleep 60

# 6. Increase to 50%
echo "Increasing traffic to canary: 50%..."
kubectl -n $NAMESPACE patch virtualservice $SERVICE --type merge \
  -p '{"spec":{"hosts":[{"name":"eventhub","http":[{"match":[{"uri":{"prefix":"/"}}],"route":[{"destination":{"host":"'$STABLE_DEPLOYMENT'"},"weight":50},{"destination":{"host":"'$CANARY_DEPLOYMENT'"},"weight":50}]}]}]}}' 
sleep 60

# 7. Full traffic to canary
echo "Routing 100% traffic to canary..."
kubectl -n $NAMESPACE patch virtualservice $SERVICE --type merge \
  -p '{"spec":{"hosts":[{"name":"eventhub","http":[{"match":[{"uri":{"prefix":"/"}}],"route":[{"destination":{"host":"'$CANARY_DEPLOYMENT'"},"weight":100}]}]}]}}' 

# 8. Promote canary to stable
echo "Promoting canary to stable..."
kubectl -n $NAMESPACE set image deployment/$STABLE_DEPLOYMENT eventhub=$NEW_IMAGE --record

echo "✅ Canary deployment successful!"
```

---

## Configuration Management

### Environment-Specific Configuration

```typescript
// config/index.ts
import { EventHubConfig } from '@eventhub/types';

const envConfigs: Record<string, EventHubConfig> = {
  development: {
    url: 'ws://localhost:8080/eventhub',
    token: () => 'dev-token',
    presenceUpdateInterval: 2000,
    presenceExpiration: 30000,
    debug: true,
  },

  staging: {
    url: process.env.STAGING_EVENTHUB_URL!,
    token: async () => {
      const response = await fetch('https://auth-staging.example.com/token');
      const { token } = await response.json();
      return token;
    },
    presenceUpdateInterval: 5000,
    presenceExpiration: 60000,
    debug: false,
  },

  production: {
    url: process.env.PRODUCTION_EVENTHUB_URL!,
    token: async () => {
      const response = await fetch('https://auth-prod.example.com/token');
      const { token } = await response.json();
      return token;
    },
    presenceUpdateInterval: 10000,
    presenceExpiration: 120000,
    debug: false,
    
    // Production-specific settings
    reconnectAttempts: 20,
    reconnectMaxDelay: 60000,
    
    // Enable all production plugins
    plugins: [
      new LoggingPlugin({ level: 'info' }),
      new MetricsPlugin({ exportTo: 'prometheus' }),
      new EncryptionPlugin(),
    ],
  },
};

export const getConfig = (env: string = process.env.NODE_ENV || 'development'): EventHubConfig => {
  const config = envConfigs[env];
  if (!config) {
    throw new Error(`Unknown environment: ${env}`);
  }
  return config;
};
```

### Secrets Management

```bash
#!/bin/bash
# scripts/setup-secrets.sh

# Using AWS Secrets Manager
aws secretsmanager create-secret \
  --name eventhub/production/jwt-secret \
  --secret-string $(openssl rand -base64 32)

aws secretsmanager create-secret \
  --name eventhub/production/db-password \
  --secret-string $(openssl rand -base64 32)

aws secretsmanager create-secret \
  --name eventhub/production/redis-password \
  --secret-string $(openssl rand -base64 32)

# Using Kubernetes
kubectl create secret generic eventhub-secrets \
  --from-literal=jwt-secret=$(openssl rand -base64 32) \
  --from-literal=db-password=$(openssl rand -base64 32) \
  --from-literal=redis-password=$(openssl rand -base64 32) \
  -n eventhub

# Reference in deployment
# env:
# - name: JWT_SECRET
#   valueFrom:
#     secretKeyRef:
#       name: eventhub-secrets
#       key: jwt-secret
```

### Configuration Validation

```typescript
// config/validation.ts
import { EventHubConfig } from '@eventhub/types';
import Joi from 'joi';

const configSchema = Joi.object<EventHubConfig>({
  url: Joi.string().uri().required(),
  token: Joi.function().required(),
  presenceUpdateInterval: Joi.number().min(1000).max(60000).default(5000),
  presenceExpiration: Joi.number().min(5000).default(30000),
  heartbeatInterval: Joi.number().min(1000).max(120000).default(10000),
  reconnect: Joi.boolean().default(true),
  reconnectAttempts: Joi.number().min(1).max(50).default(10),
  debug: Joi.boolean().default(false),
}).unknown(true);

export const validateConfig = (config: unknown): EventHubConfig => {
  const { error, value } = configSchema.validate(config, {
    abortEarly: false,
    stripUnknown: false,
  });

  if (error) {
    const details = error.details.map(d => `${d.path.join('.')}: ${d.message}`).join('\n');
    throw new Error(`Configuration validation failed:\n${details}`);
  }

  return value as EventHubConfig;
};
```

---

## Monitoring & Observability

### Key Metrics to Monitor

```typescript
// monitoring/metrics.ts
export interface EventHubMetrics {
  // Connection metrics
  activeConnections: number;
  totalConnections: number;
  connectionErrors: number;
  reconnections: number;

  // Context metrics
  activeContexts: number;
  contextSwitches: number;
  contextAvgSize: number;

  // Presence metrics
  activeUsers: number;
  totalPresenceUpdates: number;

  // Performance metrics
  presenceUpdateLatencyP50: number;  // 50th percentile
  presenceUpdateLatencyP95: number;  // 95th percentile
  presenceUpdateLatencyP99: number;  // 99th percentile
  contextSwitchLatencyP95: number;

  // Resource metrics
  memoryUsageMB: number;
  cpuUsagePercent: number;

  // Error metrics
  errorRate: number;
  errorTypes: Record<string, number>;
}

// Prometheus metrics exposition
export const exposeMetrics = (metrics: EventHubMetrics): string => {
  return `
# HELP eventhub_active_connections Current number of active WebSocket connections
# TYPE eventhub_active_connections gauge
eventhub_active_connections ${metrics.activeConnections}

# HELP eventhub_active_contexts Current number of active contexts
# TYPE eventhub_active_contexts gauge
eventhub_active_contexts ${metrics.activeContexts}

# HELP eventhub_presence_update_latency_p95 95th percentile of presence update latency
# TYPE eventhub_presence_update_latency_p95 gauge
eventhub_presence_update_latency_p95 ${metrics.presenceUpdateLatencyP95}

# HELP eventhub_context_switch_latency_p95 95th percentile of context switch latency
# TYPE eventhub_context_switch_latency_p95 gauge
eventhub_context_switch_latency_p95 ${metrics.contextSwitchLatencyP95}

# HELP eventhub_memory_usage_mb Current memory usage in MB
# TYPE eventhub_memory_usage_mb gauge
eventhub_memory_usage_mb ${metrics.memoryUsageMB}

# HELP eventhub_error_rate Current error rate (errors per second)
# TYPE eventhub_error_rate gauge
eventhub_error_rate ${metrics.errorRate}
  `;
};
```

### Grafana Dashboard Queries

```sql
-- Connection Health
SELECT rate(eventhub_active_connections[5m])

-- Presence Latency
SELECT histogram_quantile(0.95, eventhub_presence_update_latency_p95)

-- Context Switch Rate
SELECT rate(eventhub_context_switches_total[5m])

-- Error Rate
SELECT rate(eventhub_errors_total[5m])

-- Memory Trend
SELECT eventhub_memory_usage_mb
```

### Alerting Rules

```yaml
# prometheus/rules.yaml
groups:
  - name: eventhub
    interval: 30s
    rules:
      - alert: HighConnectionFailureRate
        expr: rate(eventhub_connection_errors_total[5m]) > 0.1
        for: 5m
        annotations:
          summary: "High connection failure rate"

      - alert: HighPresenceLatency
        expr: eventhub_presence_update_latency_p95 > 500
        for: 5m
        annotations:
          summary: "Presence update latency exceeds 500ms"

      - alert: LowAvailability
        expr: eventhub_active_connections / eventhub_max_connections < 0.8
        for: 10m
        annotations:
          summary: "EventHub availability below 80%"

      - alert: HighMemoryUsage
        expr: eventhub_memory_usage_mb > 1024
        for: 10m
        annotations:
          summary: "EventHub memory usage exceeds 1GB"

      - alert: HighErrorRate
        expr: rate(eventhub_errors_total[5m]) > 0.01
        for: 5m
        annotations:
          summary: "Error rate exceeds 1%"
```

---

## Performance Tuning

### Connection Pool Tuning

```typescript
// For high-concurrency scenarios
const config: EventHubConfig = {
  // Increase connection limits
  maxConcurrentRequests: 10000,
  
  // Batch updates for efficiency
  batchUpdates: true,
  batchSize: 500,
  batchInterval: 50,
  
  // Tuned timeouts
  requestTimeout: 30000,
  
  // Presence update intervals
  presenceUpdateInterval: 10000,  // Update less frequently
  presenceExpiration: 120000,     // Longer expiration
  heartbeatInterval: 30000,       // Less frequent heartbeats
};
```

### Redis Optimization

```typescript
// Redis configuration for production
const redisConfig = {
  // Connection pooling
  maxRetriesPerRequest: null,
  enableReadyCheck: false,
  enableOfflineQueue: true,
  
  // Performance
  lazyConnect: true,
  retryStrategy: (times: number) => Math.min(times * 50, 2000),
  
  // Monitoring
  enableAutoPipelining: true,
  autoPipeliningIgnoredCommands: ['info'],
  
  // Cluster mode (if using Redis cluster)
  clusterRetryStrategy: (times: number) => Math.min(times * 100, 3000),
};
```

### Database Optimization

```sql
-- Create indexes for common queries
CREATE INDEX idx_presence_context_id ON presence(context_id);
CREATE INDEX idx_presence_user_id ON presence(user_id);
CREATE INDEX idx_presence_joined_at ON presence(joined_at);

-- Create composite indexes
CREATE INDEX idx_presence_context_active ON presence(context_id, is_active);

-- Analyze query performance
EXPLAIN ANALYZE
SELECT * FROM presence WHERE context_id = $1 AND is_active = true;

-- Enable query parallelization
ALTER TABLE presence SET (parallel_workers = 4);
```

---

## Troubleshooting Guide

### Issue: High Connection Drop Rate

**Symptoms**:
- Frequent "disconnected" events
- Users frequently rejoining contexts
- High reconnection rate

**Diagnosis**:
```bash
# Check network connectivity
ping eventhub-server
netstat -an | grep ESTABLISHED | wc -l

# Check server logs
tail -f /var/log/eventhub/error.log | grep -i "disconnect\|timeout"

# Monitor connection metrics
curl http://localhost:9090/metrics | grep connection
```

**Solutions**:
1. Increase heartbeat interval if network is unstable
2. Increase TCP keep-alive settings
3. Check firewall/proxy rules
4. Verify load balancer is not terminating long-lived connections

```typescript
const config = {
  heartbeatInterval: 30000,  // Every 30 seconds instead of 10
  reconnectDelay: 3000,      // Start with 3 second delay
  reconnectMaxDelay: 60000,  // Cap at 60 seconds
  reconnectAttempts: 20,     // More attempts
};
```

### Issue: Presence Updates Delayed

**Symptoms**:
- Presence changes take >5 seconds to propagate
- Users see "stale" presence data
- Metadata updates lag

**Diagnosis**:
```bash
# Check metadata provider latency
eventHub.on('metadata:sent', (time) => console.log(`Sent in ${time}ms`));

# Check broadcast latency
const start = Date.now();
eventHub.updateMetadata({ activity: 'editing' });
setTimeout(() => {
  const latency = Date.now() - start;
  console.log(`Latency: ${latency}ms`);
}, 100);

# Check Redis latency
redis-cli --latency
```

**Solutions**:
1. Reduce `presenceUpdateInterval`
2. Reduce `batchInterval`
3. Scale up Redis
4. Check Redis replication lag
5. Optimize network bandwidth

```typescript
const config = {
  presenceUpdateInterval: 2000,  // Every 2 seconds instead of 5
  batchInterval: 50,              // Batch every 50ms instead of 100
};
```

### Issue: Memory Leak or Unbounded Growth

**Symptoms**:
- Memory usage grows over time
- Server becomes slow
- Eventually crashes with OOM

**Diagnosis**:
```bash
# Monitor memory growth
while true; do
  free -h | grep Mem
  sleep 60
done

# Get heap snapshot (Node.js)
node --inspect eventhub-server.js
# Then visit chrome://inspect

# Check active connections
curl http://localhost:9090/metrics | grep active_connections
```

**Solutions**:
1. Ensure inactive users are cleaned up
2. Configure presence expiration
3. Check for event listener leaks
4. Monitor context size

```typescript
const config = {
  expiration: {
    inactive: 300000,      // Remove inactive users after 5 minutes
    checkInterval: 60000,  // Check every 60 seconds
  },
  maxUsersPerContext: 1000,  // Prevent unbounded growth
};

// Clean up old events
eventHub.on('presence:inactive', (user) => {
  // Ensure presence is removed
  eventHub.leaveContext(user.userId);
});
```

### Issue: High CPU Usage

**Symptoms**:
- CPU constantly near 100%
- Server becomes unresponsive
- Presence updates fail

**Diagnosis**:
```bash
# Profile CPU usage
node --prof eventhub-server.js
# Run for a few minutes, then Ctrl+C
node --prof-process isolate-*.log > profile.txt

# Check hot spots
top -p $(pgrep -f eventhub-server)
```

**Solutions**:
1. Reduce frequency of matching calculations
2. Use debouncing for metadata updates
3. Optimize context matching algorithm
4. Scale horizontally

```typescript
// Optimize metadata updates
const config = {
  metadataProviders: [
    {
      key: 'viewport',
      updateInterval: 1000,
      debounce: 500,  // Don't send too frequently
      shouldUpdate: (prev, curr) => {
        // Only update if significant change
        return Math.abs(prev.x - curr.x) > 100;
      },
    },
  ],
};
```

---

## Runbooks

### Runbook 1: Emergency Scaling

**Trigger**: Traffic spike, connection limit approaching

**Steps**:
```bash
#!/bin/bash
# runbooks/scale-up.sh

set -e

# 1. Check current load
CURRENT_CONNECTIONS=$(curl -s http://metrics-server/metrics | grep active_connections | tail -1 | awk '{print $NF}')
MAX_CONNECTIONS=10000
THRESHOLD=$((MAX_CONNECTIONS * 80 / 100))

if [ $CURRENT_CONNECTIONS -gt $THRESHOLD ]; then
  echo "⚠️  Connection threshold exceeded: $CURRENT_CONNECTIONS/$MAX_CONNECTIONS"
  
  # 2. Add more nodes
  kubectl -n eventhub scale deployment/eventhub --replicas=5
  
  # 3. Wait for nodes to be ready
  kubectl -n eventhub rollout status deployment/eventhub
  
  # 4. Verify load distribution
  kubectl -n eventhub get pods -l app=eventhub
  
  # 5. Monitor metrics
  watch 'curl -s http://metrics-server/metrics | grep connection'
else
  echo "✅ Connection load is normal: $CURRENT_CONNECTIONS/$MAX_CONNECTIONS"
fi
```

### Runbook 2: Incident Response

**Trigger**: Elevated error rate, service degradation

```bash
#!/bin/bash
# runbooks/incident-response.sh

set -e

INCIDENT_ID="INC-$(date +%Y%m%d-%H%M%S)"
LOG_DIR="/var/log/incidents/$INCIDENT_ID"

echo "=== EventHub Incident Response ==="
echo "Incident ID: $INCIDENT_ID"

mkdir -p $LOG_DIR

# 1. Collect diagnostics
echo "Collecting diagnostics..."
kubectl -n eventhub describe nodes > $LOG_DIR/nodes.txt
kubectl -n eventhub get pods -l app=eventhub > $LOG_DIR/pods.txt
kubectl -n eventhub logs -l app=eventhub --tail=1000 > $LOG_DIR/logs.txt
curl -s http://localhost:9090/metrics > $LOG_DIR/metrics.txt

# 2. Check service status
echo "Checking service status..."
kubectl -n eventhub rollout status deployment/eventhub --timeout=60s > $LOG_DIR/rollout.txt

# 3. Check dependencies
echo "Checking Redis..."
redis-cli ping >> $LOG_DIR/redis.txt
redis-cli info stats >> $LOG_DIR/redis.txt

echo "Checking Database..."
psql -h $DB_HOST -U eventhub -c "SELECT COUNT(*) FROM presence;" >> $LOG_DIR/database.txt

# 4. Create incident ticket
echo "✅ Diagnostics collected to: $LOG_DIR"
echo ""
echo "Next steps:"
echo "1. Review logs: tail -f $LOG_DIR/logs.txt"
echo "2. Check metrics: cat $LOG_DIR/metrics.txt"
echo "3. Create incident: https://incident-tracker.example.com"
```

### Runbook 3: Database Migration

**Trigger**: Schema changes, data migrations

```bash
#!/bin/bash
# runbooks/migrate-database.sh

set -e

echo "=== EventHub Database Migration ==="

# 1. Pre-migration validation
echo "Pre-migration validation..."
psql -h $DB_HOST -U eventhub -d eventhub -c "
  SELECT COUNT(*) as presence_count FROM presence;
  SELECT COUNT(*) as context_count FROM contexts;
"

# 2. Backup database
echo "Creating backup..."
pg_dump -h $DB_HOST -U eventhub -d eventhub > /backups/eventhub-$(date +%Y%m%d-%H%M%S).sql

# 3. Run migration
echo "Running migration..."
npm run migrate

# 4. Post-migration validation
echo "Post-migration validation..."
psql -h $DB_HOST -U eventhub -d eventhub -c "
  SELECT COUNT(*) as presence_count FROM presence;
  SELECT COUNT(*) as context_count FROM contexts;
"

# 5. Verify application
echo "Verifying application..."
curl -f http://localhost:8080/health

echo "✅ Migration completed successfully"
```

---

## Scaling Guidelines

### Horizontal Scaling

**When to scale**: CPU >70%, Memory >80%, or Latency >500ms

```yaml
# kubernetes/hpa.yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: eventhub-hpa
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: eventhub
  minReplicas: 3
  maxReplicas: 20
  metrics:
  - type: Resource
    resource:
      name: cpu
      target:
        type: Utilization
        averageUtilization: 70
  - type: Resource
    resource:
      name: memory
      target:
        type: Utilization
        averageUtilization: 80
  behavior:
    scaleDown:
      stabilizationWindowSeconds: 300
      policies:
      - type: Percent
        value: 50
        periodSeconds: 60
    scaleUp:
      stabilizationWindowSeconds: 0
      policies:
      - type: Percent
        value: 100
        periodSeconds: 30
```

### Vertical Scaling

**When to scale**: Max throughput on single instance, single instance is bottleneck

```yaml
# kubernetes/resources.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: eventhub
spec:
  template:
    spec:
      containers:
      - name: eventhub
        resources:
          requests:
            memory: "512Mi"
            cpu: "500m"
          limits:
            memory: "2Gi"
            cpu: "2000m"
```

### Database Scaling

**Read replicas** for queries:
```sql
-- Create read replica (PostgreSQL)
CREATE PUBLICATION eventhub_publication FOR TABLE presence, contexts;

-- Create subscriber instance
CREATE SUBSCRIPTION eventhub_subscriber 
CONNECTION 'host=primary-db port=5432 dbname=eventhub'
PUBLICATION eventhub_publication;
```

---

## Disaster Recovery

### Backup Strategy

```bash
#!/bin/bash
# scripts/backup.sh

set -e

BACKUP_DATE=$(date +%Y%m%d-%H%M%S)
BACKUP_DIR="/backups/eventhub-$BACKUP_DATE"

mkdir -p $BACKUP_DIR

# Database backup
echo "Backing up database..."
pg_dump -h $DB_HOST -U eventhub -d eventhub | gzip > $BACKUP_DIR/database.sql.gz

# Redis backup
echo "Backing up Redis..."
redis-cli BGSAVE
cp /var/lib/redis/dump.rdb $BACKUP_DIR/redis-dump.rdb

# Configuration backup
echo "Backing up configuration..."
cp -r /etc/eventhub $BACKUP_DIR/config

# Upload to S3
echo "Uploading to S3..."
aws s3 sync $BACKUP_DIR s3://eventhub-backups/$BACKUP_DATE

echo "✅ Backup complete: $BACKUP_DIR"
```

### Recovery Procedure

```bash
#!/bin/bash
# scripts/recover.sh

set -e

BACKUP_DATE=$1

if [ -z "$BACKUP_DATE" ]; then
  echo "Usage: recover.sh <backup-date>"
  echo "Available backups: $(aws s3 ls s3://eventhub-backups/ | awk '{print $NF}')"
  exit 1
fi

echo "=== EventHub Recovery ==="
echo "Restoring from backup: $BACKUP_DATE"

BACKUP_DIR="/tmp/eventhub-recovery-$BACKUP_DATE"
mkdir -p $BACKUP_DIR

# Download from S3
aws s3 sync s3://eventhub-backups/$BACKUP_DATE $BACKUP_DIR

# Stop services
kubectl -n eventhub scale deployment/eventhub --replicas=0

# Restore database
echo "Restoring database..."
gunzip -c $BACKUP_DIR/database.sql.gz | psql -h $DB_HOST -U eventhub -d eventhub

# Restore Redis
echo "Restoring Redis..."
redis-cli SHUTDOWN
cp $BACKUP_DIR/redis-dump.rdb /var/lib/redis/dump.rdb
redis-server --daemonize yes

# Restart services
kubectl -n eventhub scale deployment/eventhub --replicas=3

echo "✅ Recovery complete"
```

---

## Summary

This operational guide provides:

1. **System Architecture**: Visual overview of components
2. **Pre-Deployment**: Comprehensive checklist
3. **Deployment Playbooks**: From dev to production
4. **Configuration Management**: Environment-specific setup
5. **Monitoring**: Metrics, dashboards, and alerts
6. **Performance Tuning**: Optimization strategies
7. **Troubleshooting**: Common issues and solutions
8. **Runbooks**: Emergency procedures
9. **Scaling**: Horizontal and vertical strategies
10. **Disaster Recovery**: Backup and recovery

Use this guide to operate EventHub in production with confidence.

---

**EventHub Operational Guide**  
*Version 1.0.0*  
*Last Updated: June 2024*
