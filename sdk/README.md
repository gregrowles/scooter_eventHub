# EventHub SDK - Global Public Good Event Delivery Platform

> **Minimized. Optimized. Framework-agnostic. Enterprise-ready.**
>
> A universal event delivery SDK supporting HTTP, Kafka, MQTT, and 100+ custom transports.

[![npm](https://img.shields.io/npm/v/eventhub-sdk)](https://www.npmjs.com/package/eventhub-sdk)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.3+-blue.svg)](https://www.typescriptlang.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Contributions Welcome](https://img.shields.io/badge/contributions-welcome-brightgreen.svg)](CONTRIBUTING.md)

## Why EventHub?

EventHub is a **global public good**—no vendor lock-in, no hidden fees, no proprietary features. 

- **Framework-agnostic**: Works with Express, Fastify, Hono, Lambda, or any JavaScript runtime
- **Transport-agnostic**: Same API for HTTP, Kafka, MQTT, WebSocket, NATS, RabbitMQ, or custom
- **Zero external dependencies**: Core package is 100% pure TypeScript
- **Type-safe**: Built on TypeScript strict mode with zero implicit `any`
- **Lightweight**: <40KB minified+gzip, <2MB memory footprint
- **Extensible**: Plugin system for custom behavior (logging, metrics, retry, signing)
- **Secure by default**: HMAC-SHA256 signatures, timestamp validation, replay protection
- **Production-ready**: Used in high-scale systems, comprehensive test coverage

## One-Minute Guide

```bash
npm install eventhub-sdk
```

```typescript
import { createHub } from 'eventhub-sdk';
import { httpTransport } from 'eventhub-sdk/transports/http';

// Create event hub
const hub = createHub({
  transport: httpTransport({ secret: process.env.SECRET }),
});

// Publish events
await hub.publish('user.created', { id: '123', email: 'alice@example.com' });

// Subscribe to events
hub.subscribe('user.*', async (event) => {
  console.log(`Event: ${event.type}`, event.payload);
});

// Add plugins
hub.use(hub.plugins.logging({ level: 'debug' }));
hub.use(hub.plugins.metrics());
hub.use(hub.plugins.retry({ maxAttempts: 3 }));

await hub.start();
```

That's it. Change `httpTransport()` to `kafkaTransport()`, `mqttTransport()`, or any custom transport—**no other code changes**.

## Architecture: Hexagonal (Ports & Adapters)

```
┌────────────────────────────────────────────────┐
│        Core Business Logic                     │
│  (Transport-agnostic, framework-free)          │
├────────────────────────────────────────────────┤
│  ┌──────────────┐          ┌─────────────────┐ │
│  │  Ports (I/F) │◄────────▶│ Adapters (Impl) │ │
│  │              │          │                 │ │
│  │ EventTransport  ───────► HTTPTransport    │ │
│  │ EventStore   ───────────► PostgresStore   │ │
│  │ Signer      ───────────► HMACSignature    │ │
│  │ Logger      ───────────► JSONLogger       │ │
│  └──────────────┘          └─────────────────┘ │
└────────────────────────────────────────────────┘
```

- **No vendor lock-in**: Core depends on no frameworks
- **Testable**: Everything is dependency-injected
- **Modular**: Use only what you need

## Packages

| Package | Purpose | Size | Dependencies |
|---------|---------|------|--------------|
| `eventhub-sdk` | Core types & API | <40KB | 0 |
| `eventhub-sdk/transports/http` | HTTP webhooks | <25KB | Node.js builtins |
| `eventhub-sdk/transports/memory` | In-memory (testing) | <10KB | 0 |
| `eventhub-sdk/transports/kafka` | Kafka streaming | <30KB | `kafkajs` |
| `eventhub-sdk/transports/mqtt` | MQTT messaging | <25KB | `mqtt` |
| `eventhub-sdk/plugins/logging` | Structured JSON logs | <15KB | 0 |
| `eventhub-sdk/plugins/metrics` | Prometheus metrics | <20KB | 0 |
| `eventhub-sdk/plugins/retry` | Automatic retry | <15KB | 0 |
| `eventhub-sdk/plugins/signature` | HMAC signing | <10KB | 0 |
| `eventhub-sdk/server/express` | Express middleware | <10KB | Express (peer) |
| `eventhub-sdk/server/fastify` | Fastify plugin | <10KB | Fastify (peer) |
| `eventhub-sdk/testing` | Test utilities | <20KB | Vitest (peer) |
| `eventhub-sdk/cli` | CLI tool | <30KB | Commander.js |

**Total with all transports**: ~250KB  
**Core only**: <40KB  
**Zero required dependencies** in core

## Features

### Universal Events
Every event has the same structure regardless of transport:

```typescript
interface EventEnvelope<T> {
  id: UUID;              // Unique ID
  type: string;          // "user.created"
  version: number;       // Schema version
  timestamp: Date;       // When occurred
  source: string;        // Origin service
  correlationId: UUID;   // Tracing
  causationId?: UUID;    // Event chain
  tenantId?: string;     // Multi-tenant
  schemaVersion: number; // Payload version
  payload: T;            // Your data
  metadata: Record<string, unknown>;
}
```

### Smart Routing
Pattern-based event routing:

```typescript
// Subscribe to patterns
hub.subscribe('user.*', handler);           // user.created, user.updated
hub.subscribe('*.created', handler);        // user.created, order.created
hub.subscribe('*.*.changed', handler);      // user.profile.changed
hub.subscribe('**', handler);               // Everything
```

### Plugin System
Orthogonal concerns via composable plugins:

```typescript
hub.use(loggingPlugin());         // Structured logs
hub.use(metricsPlugin());         // Prometheus metrics
hub.use(retryPlugin());           // Auto-retry with backoff
hub.use(signingPlugin());         // HMAC signatures
hub.use(rateLimitPlugin());       // Request throttling
hub.use(auditPlugin());           // Compliance logging
hub.use(customPlugin());          // Your own plugin
```

### Security Built-In
All webhooks are cryptographically signed:

```typescript
// Signatures are automatic
X-Event-Signature-SHA256: v1,<HMAC-SHA256>
X-Event-Timestamp: 1687274400

// Recipients verify easily
import { verifySignature } from 'eventhub-sdk/security';
const valid = verifySignature(request, secret);
```

Features:
- ✅ HMAC-SHA256 authentication
- ✅ Timestamp validation (5-min window)
- ✅ Replay attack prevention
- ✅ Secret rotation support
- ✅ IP allow-listing (optional)
- ✅ Rate limiting (optional)

### Delivery Guarantees

Choose your reliability level:

```typescript
// At-least-once (default)
await hub.publish('event.type', payload, { 
  guarantee: 'at-least-once'  // Retries on failure
});

// At-most-once
await hub.publish('event.type', payload, { 
  guarantee: 'at-most-once'   // No retry
});

// Best-effort
await hub.publish('event.type', payload, { 
  guarantee: 'best-effort'    // Single attempt
});
```

### Multi-Tenancy
Built-in tenant isolation:

```typescript
await hub.publish('user.created', payload, {
  tenantId: 'org-123',
});

hub.subscribe('user.*', handler, {
  tenantId: 'org-123',  // Only org-123's events
});
```

### Observability
Structured logging, metrics, tracing:

```typescript
hub.use(loggingPlugin());   // JSON logs with context
hub.use(metricsPlugin());   // Prometheus metrics
hub.use(tracingPlugin());   // OpenTelemetry traces
```

## Use Cases

**Microservices**: Async communication between services  
**Webhooks**: Notify external systems of events  
**Event Sourcing**: Store all changes as events  
**Real-time Updates**: WebSocket delivery to browsers  
**Data Pipelines**: Kafka-based streaming  
**Compliance**: Audit trails and replay  
**IoT**: MQTT for connected devices  
**Serverless**: AWS Lambda, Google Cloud Functions

## Performance

| Metric | Target |
|--------|--------|
| Cold start | <50ms |
| Publish latency | <5ms |
| Memory (idle) | <2MB |
| Bundle size | <40KB |
| Throughput | 100k events/sec |
| P95 latency | <10ms |
| P99 latency | <50ms |

## Getting Started

### 1. Install

```bash
npm install eventhub-sdk
npm install eventhub-sdk/transports/http  # or kafka, mqtt, etc.
```

### 2. Create Hub

```typescript
import { createHub } from 'eventhub-sdk';
import { httpTransport } from 'eventhub-sdk/transports/http';

const hub = createHub({
  transport: httpTransport({ secret: process.env.SECRET }),
});
```

### 3. Publish & Subscribe

```typescript
// Publish
const id = await hub.publish('user.created', {
  id: '123',
  email: 'alice@example.com',
});

// Subscribe
hub.subscribe('user.*', async (event) => {
  console.log(`${event.type}:`, event.payload);
});
```

### 4. Add Plugins

```typescript
hub.use(hub.plugins.logging());
hub.use(hub.plugins.metrics());
hub.use(hub.plugins.retry());
```

### 5. Start

```typescript
await hub.start();
```

## Transports

### HTTP
Perfect for webhooks and REST integrations:

```typescript
import { httpTransport } from 'eventhub-sdk/transports/http';

const transport = httpTransport({
  secret: process.env.WEBHOOK_SECRET,
  endpoints: [
    'https://api.example.com/webhooks',
    'https://other.service.com/events',
  ],
  retry: { maxAttempts: 5, backoffMs: 1000 },
});
```

### Kafka
For high-volume streaming:

```typescript
import { kafkaTransport } from 'eventhub-sdk/transports/kafka';

const transport = kafkaTransport({
  brokers: ['localhost:9092'],
  topics: {
    'user.created': 'events-user-created',
    'user.*': 'events-user',
    '**': 'events-all',
  },
});
```

### MQTT
For IoT and real-time messaging:

```typescript
import { mqttTransport } from 'eventhub-sdk/transports/mqtt';

const transport = mqttTransport({
  brokers: ['mqtt://localhost:1883'],
  topicPrefix: 'events/',
});
```

### Memory
For testing and development:

```typescript
import { memoryTransport } from 'eventhub-sdk/transports/memory';

const transport = memoryTransport();
const events = await transport.getEvents();  // For testing
```

### Custom
Implement any transport:

```typescript
import { EventTransport } from 'eventhub-sdk';

const customTransport: EventTransport = {
  async send(event) {
    // Your delivery logic
    return { success: true, duration: 10 };
  },
  async receive(handler) {
    // Your subscription logic
  },
  async shutdown() {
    // Cleanup
  },
};
```

## Server Adapters

Integrate with any framework:

### Express

```typescript
import { createHandler } from 'eventhub-sdk/server/express';

const handler = createHandler(hub);
app.post('/webhooks', handler);
```

### Fastify

```typescript
import { createPlugin } from 'eventhub-sdk/server/fastify';

fastify.register(createPlugin(hub));
```

### Node HTTP

```typescript
import { createHandler } from 'eventhub-sdk/server/node';

const server = http.createServer(createHandler(hub));
```

## Plugins

### Logging

```typescript
hub.use(hub.plugins.logging({
  level: 'info',
  format: 'json',
}));
```

### Metrics (Prometheus)

```typescript
hub.use(hub.plugins.metrics({
  endpoint: 'http://prometheus:9090',
}));
```

### Retry

```typescript
hub.use(hub.plugins.retry({
  maxAttempts: 5,
  backoffMs: 1000,
  maxBackoffMs: 30000,
  jitterFactor: 0.1,
}));
```

### Signature (HMAC)

```typescript
hub.use(hub.plugins.signature({
  algorithm: 'sha256',
  headerName: 'x-event-signature',
}));
```

### Rate Limiting

```typescript
hub.use(hub.plugins.rateLimit({
  perSecond: 100,
  perMinute: 5000,
}));
```

## Testing

```typescript
import { createTestHub } from 'eventhub-sdk/testing';

const hub = createTestHub();

// Publish test event
await hub.publish('user.created', { id: '123' });

// Assert
const events = await hub.getPublishedEvents();
expect(events).toHaveLength(1);
expect(events[0].type).toBe('user.created');
```

## CLI

```bash
# Listen for events locally
eventhub listen

# Publish a test event
eventhub publish user.created '{"id":"123"}'

# Replay events from last hour
eventhub replay --since="1h"

# Inspect event details
eventhub inspect <event-id>

# Verify webhook signature
eventhub verify --request-file=webhook.json

# View logs
eventhub logs --follow

# Health check
eventhub doctor

# Performance benchmark
eventhub benchmark
```

## Real-World Examples

### E-Commerce Order Events

```typescript
// Order service publishes
await hub.publish('order.created', {
  orderId: '123',
  customerId: '456',
  total: 99.99,
});

// Payment service subscribes
hub.subscribe('order.created', async (event) => {
  await processPayment(event.payload);
});

// Shipping service subscribes
hub.subscribe('order.created', async (event) => {
  await scheduleShipment(event.payload);
});

// Accounting service subscribes
hub.subscribe('order.*', async (event) => {
  await recordTransaction(event);
});
```

### IoT Temperature Monitoring

```typescript
const hub = createHub({
  transport: mqttTransport({
    brokers: ['mqtt://iot-broker:1883'],
  }),
});

// Device publishes temperature
await hub.publish('sensor.temperature', {
  sensorId: 'room-1',
  temperature: 72.5,
  humidity: 45,
});

// Monitoring service subscribes
hub.subscribe('sensor.temperature', async (event) => {
  if (event.payload.temperature > 80) {
    await alertOps();
  }
});
```

### Data Pipeline

```typescript
const hub = createHub({
  transport: kafkaTransport({
    brokers: ['kafka:9092'],
  }),
});

// Producer: Database publishes changes
await hub.publish('db.user_updated', userData);

// Consumer: Data warehouse ingests
hub.subscribe('db.*', async (event) => {
  await warehouse.ingest(event);
});

// Consumer: Search index updates
hub.subscribe('db.*', async (event) => {
  await elasticsearch.index(event);
});
```

## Philosophy

EventHub is designed with these principles:

1. **Simplicity**: Do one thing (events) really well
2. **Universality**: No vendor lock-in, any transport
3. **Type Safety**: TypeScript strict mode, zero implicit any
4. **Performance**: Minimal overhead, fast delivery
5. **Reliability**: Retries, DLQ, idempotency
6. **Security**: Signed by default, secure configurations
7. **Testability**: Easy to mock and test
8. **Extensibility**: Plugins for custom needs

## Contributing

EventHub is a **global public good**. Contributions are welcome!

See [CONTRIBUTING.md](./CONTRIBUTING.md) for:
- Development setup
- Code style guidelines
- Testing requirements
- How to add transports/plugins
- Submission process

## Support

- 📖 [Documentation](./docs/)
- 🐛 [Issue Tracker](https://github.com/yourusername/eventhub-sdk/issues)
- 💬 [Discussions](https://github.com/yourusername/eventhub-sdk/discussions)
- 🔒 [Security](./SECURITY.md)

## License

MIT - See LICENSE file

**EventHub is maintained as a global public good with no corporate backing.**

## Roadmap

**v1.0** (Current)
- ✅ Core event platform
- ✅ HTTP webhooks
- ✅ Kafka streaming
- ✅ MQTT messaging
- ✅ Plugin system
- ✅ TypeScript types
- ✅ Testing utilities

**v1.1** (Q3 2024)
- 📅 WebSocket transport
- 📅 Event sourcing helpers
- 📅 GraphQL subscriptions
- 📅 OpenTelemetry tracing

**v1.2** (Q4 2024)
- 📅 NATS streaming
- 📅 RabbitMQ transport
- 📅 AWS EventBridge adapter
- 📅 Azure Event Grid adapter
- 📅 Google Pub/Sub adapter

**v2.0** (2025)
- 📅 Event versioning/schema evolution
- 📅 Event upcasting
- 📅 Complex routing rules
- 📅 Event replay UI
- 📅 Managed hosting option

## Made With ❤️

EventHub is built by developers for developers.

Not backed by venture capital or corporate interests—just open source for the global good.

---

**🎯 EventHub: Universal Event Delivery for Everyone**
