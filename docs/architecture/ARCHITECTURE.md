# Event Platform SDK Architecture

## Overview

The Event Platform SDK is a **production-grade, framework-agnostic event delivery system** built on **Hexagonal Architecture (Ports & Adapters)**.

It treats HTTP webhooks as just one transport mechanism, while supporting Kafka, MQTT, WebSockets, NATS, RabbitMQ, and custom transports with equal first-class support.

## Core Philosophy

```
┌─────────────────────────────────────────────┐
│         Core Business Logic                 │
│  (Transport-agnostic event processing)      │
└───┬────────────────────────────────────┬────┘
    │                                    │
┌───▼──────────────┐            ┌──────▼──────────────┐
│   Ports (I/F)    │            │  Adapters (Impl)   │
│                  │            │                    │
│ - EventTransport │ ◄──────────┤ - HttpTransport    │
│ - EventStore     │            │ - KafkaTransport   │
│ - SigningStrat.  │            │ - MemoryTransport  │
│ - Logger         │            │ - PostgresStore    │
│ - RateLimiter    │            │ - RedisStore       │
└──────────────────┘            └────────────────────┘
```

**Core is never coupled to implementation details.** Everything external is behind an interface.

## Architecture Layers

### 1. Core Layer (`@eventplatform/core`)

**Responsibility**: Business logic, interfaces, and orchestration.

**Does NOT depend on**:
- HTTP, Kafka, or any specific transport
- Database libraries
- Logging libraries
- Cloud providers

**Exports**:
- Type definitions (`EventEnvelope`, `EventTransport`, etc.)
- Interfaces for all abstractions
- Event dispatcher and router
- Plugin system
- Core orchestrator (`EventPlatform`)

```typescript
// Core is framework-agnostic
export interface EventTransport {
  send<T>(event: EventEnvelope<T>): Promise<DeliveryResult>;
  receive(handler: EventHandler): Promise<void>;
  shutdown(): Promise<void>;
}

export interface EventPlatform {
  publish<T>(type: string, payload: T, options?: PublishOptions): Promise<UUID>;
  subscribe<T>(pattern: string, handler: EventHandler<T>): Promise<() => Promise<void>>;
  use(plugin: EventPlugin): void;
}
```

### 2. Transport Adapters

Each transport is a separate package implementing the `EventTransport` interface.

**Examples**:
- `@eventplatform/transport-http` - HTTP/HTTPS webhooks
- `@eventplatform/transport-kafka` - Kafka producer/consumer
- `@eventplatform/transport-memory` - In-memory (testing)
- `@eventplatform/transport-mqtt` - MQTT publish/subscribe
- `@eventplatform/transport-websocket` - WebSocket bidirectional
- `@eventplatform/transport-nats` - NATS JetStream

Transports are **interchangeable**:

```typescript
// Just change the transport, everything else works
const events = createEventPlatform({
  transport: httpTransport(config),  // or kafkaTransport, mqttTransport, etc.
});

events.publish("user.created", payload);  // Same code, different transport
```

### 3. Storage Adapters

Persist events, delivery logs, and audit trails.

**Interfaces**:
- `EventStore` - Event persistence
- `DeliveryLog` - Track delivery attempts
- `AuditLog` - Compliance

**Implementations**:
- Memory (default, testing)
- PostgreSQL
- Redis
- SQLite
- Custom implementations

### 4. Plugin System

Plugins extend core functionality **without modifying core code**.

**Hook Points** (in event lifecycle order):
1. `beforePublish` - Before event is sent
2. `afterPublish` - After publication attempt
3. `beforeDeliver` - Before transport delivery
4. `afterDeliver` - After transport delivery
5. `onError` - On any error
6. `onRetry` - On retry
7. `onSuccess` - On successful delivery
8. `onDLQ` - Event dead-lettered

**Built-in Plugins**:
- `@eventplatform/plugins/retry` - Retry with backoff
- `@eventplatform/plugins/signature` - HMAC signing
- `@eventplatform/plugins/metrics` - Prometheus metrics
- `@eventplatform/plugins/logging` - Structured logging
- `@eventplatform/plugins/rate-limit` - Rate limiting
- `@eventplatform/plugins/replay` - Event replay
- `@eventplatform/plugins/audit` - Audit trail
- `@eventplatform/plugins/opentelemetry` - Distributed tracing

**Usage**:
```typescript
const events = createEventPlatform(config);

events.use(loggingPlugin({ level: 'debug' }));
events.use(metricsPlugin({ endpoint: 'http://prometheus:9090' }));
events.use(signaturePlugin({ secret: process.env.WEBHOOK_SECRET }));
events.use(replayPlugin({ storage: postgresStorage }));
```

Plugins are **composable** and execute in registration order.

### 5. Server Adapters

HTTP endpoint handlers for incoming webhook calls.

**Packages**:
- `@eventplatform/server/express` - Express middleware
- `@eventplatform/server/fastify` - Fastify plugin
- `@eventplatform/server/hono` - Hono middleware
- `@eventplatform/server/node` - Native Node HTTP

**Provides**:
- `createEventHandler()` - Create HTTP handler
- `verifySignature()` - Validate webhook signature
- `parseEvent()` - Parse request body
- `replySuccess()` - Send 2xx response
- `replyFailure()` - Send error response

### 6. Developer Tools

**CLI** (`@eventplatform/cli`):
```bash
events listen                  # Listen for events locally
events publish user.created    # Publish a test event
events replay --since="1h"     # Replay events from 1 hour ago
events inspect <event-id>      # Inspect event details
events verify                  # Verify webhook signatures
events logs --follow           # Stream event logs
events doctor                  # Health check
events benchmark               # Performance tests
events mock                    # Mock event server
```

**Testing** (`@eventplatform/testing`):
```typescript
import { createMockServer, createFakeEvent } from '@eventplatform/testing';

const server = createMockServer();
await server.start();

// Publish test events
await server.emit('user.created', { id: '123', name: 'Alice' });

// Assert
expect(await server.getEvents()).toHaveLength(1);
```

**React Hooks** (`@eventplatform/react`):
```typescript
const events = useEventPlatform();
const { publish } = usePublisher<UserCreated>();
const subscribers = useSubscriber('user.*');
const history = useEventHistory({ limit: 100 });
```

## Event Flow

### Publishing an Event

```
Application
    │
    ▼
┌─────────────────────────────────┐
│ EventPlatform.publish()         │
│ - Validate input                │
│ - Create EventEnvelope          │
│ - Generate ID, timestamp        │
└────────────┬────────────────────┘
             │
             ▼
┌─────────────────────────────────┐
│ Plugin Hook: beforePublish       │
│ - Validate schema               │
│ - Check rate limits             │
│ - Log publication               │
└────────────┬────────────────────┘
             │
             ▼
┌─────────────────────────────────┐
│ EventStore.storeEvent()         │
│ - Persist for audit/replay      │
└────────────┬────────────────────┘
             │
             ▼
┌─────────────────────────────────┐
│ EventDispatcher.dispatch()      │
│ - Match event type to handlers  │
│ - Execute subscriptions         │
└────────────┬────────────────────┘
             │
             ▼
┌─────────────────────────────────┐
│ EventTransport.send()           │
│ - (HTTP: POST /webhook)         │
│ - (Kafka: produce)              │
│ - (Memory: invoke handler)      │
└────────────┬────────────────────┘
             │
             ▼
┌─────────────────────────────────┐
│ Plugin Hook: afterPublish       │
│ - Emit metrics                  │
│ - Update delivery status        │
│ - Log result                    │
└────────────┬────────────────────┘
             │
             ▼
        Return UUID
```

### Receiving an Event (Webhook)

```
HTTP POST /webhook
    │
    ▼
┌─────────────────────────────────┐
│ verifySignature()               │
│ - Check HMAC-SHA256             │
│ - Validate timestamp            │
│ - Prevent replay attacks        │
└────────────┬────────────────────┘
             │
             ▼
┌─────────────────────────────────┐
│ parseEvent()                    │
│ - Parse JSON body               │
│ - Create EventEnvelope          │
└────────────┬────────────────────┘
             │
             ▼
┌─────────────────────────────────┐
│ Plugin Hook: beforeDeliver      │
│ - Validate content              │
│ - Check authorization           │
└────────────┬────────────────────┘
             │
             ▼
┌─────────────────────────────────┐
│ Application Handler             │
│ - Process event                 │
│ - Update database               │
└────────────┬────────────────────┘
             │
             ▼
┌─────────────────────────────────┐
│ Plugin Hook: afterDeliver       │
│ - Log success                   │
│ - Emit metrics                  │
└────────────┬────────────────────┘
             │
             ▼
    HTTP 200 OK
    (Idempotency key in response)
```

## Event Routing

Events are routed based on **type patterns** supporting wildcards.

### Pattern Matching

| Pattern | Matches | Doesn't Match |
|---------|---------|---------------|
| `user.created` | `user.created` | `user.updated`, `user.details.changed` |
| `user.*` | `user.created`, `user.updated` | `user.details.changed`, `order.created` |
| `*.created` | `user.created`, `order.created` | `user.updated`, `user.details.changed` |
| `*.*.changed` | `user.details.changed` | `user.changed`, `created` |
| `v1.*` | `v1.user.created`, `v1.order.shipped` | `v2.user.created` |
| `**` | Everything | Nothing |

### Routing Algorithm

1. Split event type into segments: `user.created` → `['user', 'created']`
2. Split pattern into segments: `user.*` → `['user', '*']`
3. Match segment-by-segment:
   - Exact match: `'user'` == `'user'` ✓
   - Wildcard `*`: matches one segment
   - Wildcard `**`: matches zero or more segments
4. Execute matching handlers in priority order

## Plugin System Details

### Plugin Lifecycle

```typescript
// 1. Create plugin
const plugin: EventPlugin = {
  name: 'my-plugin',
  version: '1.0.0',
  on: (hook, handler) => { /* ... */ },
  initialize: async () => { /* setup */ },
  shutdown: async () => { /* cleanup */ },
};

// 2. Register with platform
events.use(plugin);

// 3. Plugin is initialized
// await plugin.initialize()

// 4. Hooks are called during event lifecycle
// plugin.on('beforePublish', async (ctx) => { /* ... */ })

// 5. On shutdown, cleanup runs
// await plugin.shutdown()
```

### Hook Execution Order

Hooks execute **in registration order** (FIFO):

```typescript
events.use(validationPlugin());  // Hook 1
events.use(loggingPlugin());     // Hook 2
events.use(metricsPlugin());     // Hook 3

// When publishing:
// 1. validationPlugin.beforePublish()
// 2. loggingPlugin.beforePublish()
// 3. metricsPlugin.beforePublish()
```

### Error Handling in Plugins

If a plugin throws:
1. Error is caught
2. `onError` hooks are called
3. Delivery may be retried (depends on error type)
4. If permanent: event goes to DLQ

## Delivery Guarantees

### At-Least-Once (Default)

Event is delivered at least once, possibly more.

**When to use**: Non-idempotent operations where missed events are worse than duplicates.

**Implementation**:
- Event stored before delivery
- Delivery retried on failure
- No deduplication

### At-Most-Once

Event is delivered at most once, possibly not at all.

**When to use**: Fire-and-forget metrics, analytics.

**Implementation**:
- No retry on failure
- No event persistence required

### Best-Effort

Event is delivered once, no retry.

**When to use**: Real-time notifications, status updates.

**Implementation**:
- Single delivery attempt
- No retry

## Multi-Tenancy

The platform supports multi-tenant deployments:

```typescript
// Each event can have a tenant ID
events.publish('user.created', payload, {
  tenantId: 'org-123',
});

// Subscriptions can be tenant-scoped
events.subscribe('user.created', handler, {
  tenantId: 'org-123',  // Only receives this tenant's events
});

// Storage isolates by tenant
const events = queryEvents({ tenantId: 'org-123' });
```

## Performance Characteristics

| Metric | Target | Details |
|--------|--------|---------|
| Cold start | < 50ms | Time to first publish |
| Publish latency | < 5ms | Time to envelope creation + storage |
| Idle memory | < 2MB | Baseline memory usage |
| Bundle size | < 40KB | ESM minified + gzip |
| Throughput | 100k events/sec | On suitable transport |
| P95 latency | < 10ms | 95th percentile delivery |
| P99 latency | < 50ms | 99th percentile delivery |

## Deployment Models

### Monolithic

Single process handles publishing and delivery:

```
Application Server
├── EventPlatform
├── HttpTransport
└── PostgresStore
```

**Pros**: Simple, low latency
**Cons**: Scaling challenges

### Distributed Publisher + Consumers

Event published to queue, consumed by workers:

```
Application Server     Worker 1
└── Publish ───────┐   ├── Consume
                   └──▶ Kafka Topic ──┤ Handler
                         │           │
                         └──────────▶ Worker N
```

**Pros**: Scales independently
**Cons**: Operational complexity

### Serverless

Events published to cloud event bus:

```
Lambda (publish)
        │
        ▼
AWS EventBridge ──▶ Lambda (handler 1)
        │
        └─────────▶ Lambda (handler 2)
```

**Pros**: Auto-scaling, pay-per-use
**Cons**: Cold starts, limited customization

## Testing Strategy

### Unit Tests

Test individual components in isolation:
- Router pattern matching
- Event envelope creation
- Retry logic
- Signature validation

### Integration Tests

Test multiple components together:
- Publish → Store → Dispatch flow
- Plugin hook execution
- Transport delivery
- Signature verification

### Contract Tests

Verify transports conform to `EventTransport` interface:
- All transports must pass same test suite
- Enables swapping implementations

### E2E Tests

Test complete workflows:
- Publish → Deliver → Store
- With actual HTTP servers (mock servers)
- With actual databases
- With actual cloud services

## Security Considerations

### Signature Validation

All webhook deliveries are signed with **HMAC-SHA256**:

```
Signature = base64(HMAC-SHA256(body, secret))
Header: X-Event-Signature-SHA256: v1,<signature>
```

Recipients verify the signature to ensure authenticity.

### Timestamp Validation

All signatures include a timestamp to prevent replay attacks:

```
X-Event-Timestamp: 1687274400
```

Recipients reject events older than 5 minutes (configurable).

### Secret Rotation

Support rotating secrets without downtime:

```typescript
const config = {
  currentSecret: 'new-secret-2024',
  previousSecrets: ['old-secret-2024', 'very-old-secret-2024'],
};
```

Signatures validated against all active secrets.

### Rate Limiting

Rate limiter plugin prevents abuse:

```typescript
events.use(rateLimitPlugin({
  perSecond: 100,
  perMinute: 5000,
  perHour: 100000,
}));
```

### IP Allow Lists

Optional IP whitelisting for webhooks:

```typescript
const config = {
  allowedIps: ['192.168.1.0/24', '10.0.0.1'],
};
```

## Observability

### Metrics

Emit metrics for all important operations:
- `events_published_total` - Events published
- `events_delivered_total` - Events successfully delivered
- `events_failed_total` - Events failed
- `events_retried_total` - Delivery retries
- `event_publish_duration_seconds` - Publish latency
- `event_delivery_duration_seconds` - Delivery latency
- `dlq_size_total` - Dead letter queue size

### Logging

Structured JSON logging with context:

```json
{
  "timestamp": "2024-01-01T12:00:00Z",
  "level": "info",
  "event": "user.created",
  "eventId": "550e8400-e29b-41d4-a716-446655440000",
  "correlationId": "req-123",
  "traceId": "trace-456",
  "action": "published",
  "duration": 2.5
}
```

### Tracing

OpenTelemetry integration for distributed tracing:

```typescript
events.use(opentelemetryPlugin({
  tracer: tracer,
  exportEndpoint: 'http://jaeger:4318',
}));
```

Traces propagate across services via `traceId` and `spanId`.

## Summary

The Event Platform SDK architecture provides:

✅ **Flexibility** - Swap transports without code changes  
✅ **Extensibility** - Plugins for orthogonal concerns  
✅ **Testability** - Pure interfaces, dependency injection  
✅ **Performance** - Optimized critical paths  
✅ **Reliability** - Retry, DLQ, delivery tracking  
✅ **Security** - HMAC signing, replay protection  
✅ **Observability** - Metrics, logs, traces  
✅ **Scalability** - Horizontal scaling, stateless workers  

This foundation enables the platform to evolve from a JavaScript webhook library into a **mature, multi-transport event delivery ecosystem**.
