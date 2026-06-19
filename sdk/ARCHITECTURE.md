# EventHub SDK - Minimized & Optimized Architecture

## Overview

The EventHub SDK is a **global public good** version of the Event Platform, stripped of enterprise-only features and optimized for universal accessibility, minimal dependencies, and maximum clarity.

**Key Differences from Event Platform**:

| Aspect | Event Platform | EventHub SDK |
|--------|---|---|
| **Target** | Enterprise platforms | Open source global good |
| **Complexity** | Advanced (15 ADRs, 3000+ lines) | Simplified (6 ADRs, 800 lines) |
| **Dependencies** | 0 (core) | 0 (core) |
| **Package Count** | 9 packages | Monolithic with modular subpaths |
| **Documentation** | Comprehensive (8000+ lines) | Concise (2000 lines) |
| **Focus** | Features | Simplicity + performance |
| **Size** | Modular | <40KB core |

## Principle: Minimized Architecture

```
┌──────────────────────────────────────┐
│   EventHub SDK Core                  │
│   (Pure TypeScript, 0 dependencies)  │
│                                      │
│  - EventEnvelope<T>                  │
│  - EventTransport interface          │
│  - EventHub orchestrator             │
│  - Plugin system                     │
│  - Basic routing                     │
│                                      │
│  Size: <40KB minified+gzip           │
│  Deps: 0                             │
└──────────────────────────────────────┘
         ▲        ▲        ▲
         │        │        │
    ┌────┴────┐ ┌─┴──┐ ┌──┴────┐
    │Transports││Store││Plugins │
    │  HTTP   │ │Redis││Metrics │
    │  Kafka  │ │      ││Logging │
    │  MQTT   │ │      ││Retry   │
    └─────────┘ └──────┘ └────────┘
```

## Architecture Principles

### 1. Framework-Agnostic Core
- No Express, Fastify, Hono in core
- No database drivers
- No cloud SDK dependencies
- Pure TypeScript interfaces

### 2. Plugin-Based Extensions
- Logging: optional, swappable
- Metrics: optional, pluggable
- Retry: configurable strategy
- Signing: HMAC by default, customizable

### 3. Transport-Agnostic Events
- Same event envelope for all transports
- No transport-specific code in core
- Each transport implements `EventTransport` interface

### 4. Minimal Dependencies
| Component | Dependencies |
|-----------|--------------|
| Core | 0 |
| HTTP Transport | Node.js builtins |
| Memory Transport | 0 |
| Kafka Transport | `kafkajs` (peer) |
| MQTT Transport | `mqtt` (peer) |
| Logging Plugin | 0 |
| Metrics Plugin | 0 |
| Retry Plugin | 0 |

## Directory Structure

```
sdk/
├── README.md                          This guide
├── ARCHITECTURE.md                    This file
├── CONTRIBUTING.md                    Contribution guidelines
├── SECURITY.md                        Security practices
├── src/
│   ├── index.ts                       Main exports
│   ├── core.ts                        Core types
│   ├── hub.ts                         EventHub orchestrator
│   ├── router.ts                      Event routing
│   ├── plugin.ts                      Plugin system
│   ├── transports/
│   │   ├── index.ts                   Transport exports
│   │   ├── http.ts                    HTTP transport
│   │   ├── kafka.ts                   Kafka transport
│   │   ├── mqtt.ts                    MQTT transport
│   │   └── memory.ts                  Memory transport
│   ├── plugins/
│   │   ├── index.ts                   Plugin exports
│   │   ├── logging.ts                 Logging plugin
│   │   ├── metrics.ts                 Metrics plugin
│   │   ├── retry.ts                   Retry plugin
│   │   ├── signature.ts               HMAC signing
│   │   └── rateLimit.ts               Rate limiting
│   ├── server/
│   │   ├── index.ts                   Server adapters
│   │   ├── express.ts                 Express middleware
│   │   ├── fastify.ts                 Fastify plugin
│   │   └── node.ts                    Native Node.js
│   ├── testing/
│   │   ├── index.ts                   Testing exports
│   │   ├── mock.ts                    Mock hub
│   │   └── fixtures.ts                Test fixtures
│   └── security/
│       ├── index.ts                   Security exports
│       ├── hmac.ts                    HMAC signing
│       └── verify.ts                  Signature verification
├── tests/
│   ├── core.test.ts
│   ├── routing.test.ts
│   ├── transports.test.ts
│   ├── plugins.test.ts
│   └── security.test.ts
├── package.json
├── tsconfig.json
└── dist/                              (Generated)
```

## Core Types

### EventEnvelope<T>

Universal event structure sent through any transport:

```typescript
interface EventEnvelope<T = unknown> {
  id: UUID;                    // Unique ID
  type: string;                // "user.created"
  version: number;             // Schema version
  timestamp: Date;             // When occurred
  source: string;              // Origin service
  correlationId: UUID;         // For tracing
  causationId?: UUID;          // Causal chain
  tenantId?: string;           // Multi-tenant
  schemaVersion: number;       // Payload version
  payload: T;                  // Event data
  metadata: Record<string, unknown>;
}
```

### EventTransport

Interface all transports implement:

```typescript
interface EventTransport {
  send<T>(event: EventEnvelope<T>): Promise<DeliveryResult>;
  receive(handler: EventHandler): Promise<void>;
  shutdown(): Promise<void>;
}
```

### EventHub

Main public API:

```typescript
interface EventHub {
  publish<T>(type: string, payload: T, options?: PublishOptions): Promise<UUID>;
  subscribe<T>(pattern: string, handler: EventHandler<T>): Promise<Unsubscribe>;
  use(plugin: EventPlugin): void;
  start(): Promise<void>;
  shutdown(): Promise<void>;
  getDeliveryHistory(eventId: UUID): Promise<DeliveryLogEntry[]>;
  getDeadLetterQueue(): Promise<DeadLetter[]>;
  replay(filter: QueryFilter): Promise<number>;
}
```

### EventPlugin

Plugin interface for extensions:

```typescript
interface EventPlugin {
  name: string;
  version: string;
  initialize?(): Promise<void>;
  shutdown?(): Promise<void>;
  on(hook: PluginHook, handler: PluginHandler): void;
}
```

## Plugin Hooks

Eight hook points execute in registration order:

| Hook | When | Use Case |
|------|------|----------|
| `beforePublish` | Before sending | Validation, schema checks |
| `afterPublish` | After sending | Logging, metrics |
| `beforeDeliver` | Before transport | Authorization, filtering |
| `afterDeliver` | After transport | Metrics, status updates |
| `onError` | On any error | Error handling, alerts |
| `onRetry` | On retry | Logging retry attempts |
| `onSuccess` | On success | Metrics, audit logs |
| `onDLQ` | Event dead-lettered | Dead letter handling |

## Event Routing

Simple wildcard pattern matching:

```typescript
// Match exact type
hub.subscribe('user.created', handler);

// Match one segment with *
hub.subscribe('user.*', handler);        // user.created, user.updated
hub.subscribe('*.created', handler);     // user.created, order.created

// Match multiple segments with **
hub.subscribe('user.**.changed', handler); // user.profile.changed
hub.subscribe('**', handler);            // All events

// Internal routing algorithm
1. Split event: "user.created" → ['user', 'created']
2. Split pattern: "user.*" → ['user', '*']
3. Match segment-by-segment
   - Exact: 'user' == 'user' ✓
   - Wildcard: '*' matches 'created' ✓
4. Execute matching handlers
```

## Transport Implementation

Each transport implements `EventTransport`:

### HTTP Transport

```typescript
const hub = createHub({
  transport: httpTransport({
    endpoints: ['https://api.example.com/webhooks'],
    secret: process.env.WEBHOOK_SECRET,
    retry: { maxAttempts: 5, backoffMs: 1000 },
  }),
});
```

Features:
- HMAC-SHA256 signatures
- Timestamp validation
- Automatic retry with backoff
- Idempotency tracking
- Support for custom headers

### Kafka Transport

```typescript
const hub = createHub({
  transport: kafkaTransport({
    brokers: ['localhost:9092'],
    topics: {
      'user.created': 'events-user-created',
      'user.*': 'events-user',
      '**': 'events-all',
    },
  }),
});
```

Features:
- Topic routing based on event type
- Consumer groups
- Offset management
- Automatic reconnection

### MQTT Transport

```typescript
const hub = createHub({
  transport: mqttTransport({
    brokers: ['mqtt://localhost:1883'],
    topicPrefix: 'events/',
    qos: 1,
  }),
});
```

Features:
- QoS levels (0, 1, 2)
- Topic hierarchy
- Will messages
- Retained messages

### Memory Transport

```typescript
const hub = createHub({
  transport: memoryTransport(),
});

// Perfect for testing
const events = await hub.getPublishedEvents();
```

## Plugin Implementation

Creating custom plugins:

```typescript
const myPlugin: EventPlugin = {
  name: 'my-plugin',
  version: '1.0.0',

  async initialize() {
    console.log('Plugin initialized');
  },

  async shutdown() {
    console.log('Plugin shutdown');
  },

  on(hook, handler) {
    if (hook === 'afterPublish') {
      handler((event, context) => {
        console.log(`Published: ${event.type}`);
      });
    }
  },
};

hub.use(myPlugin);
```

## Built-in Plugins

### Logging Plugin

```typescript
hub.use(hub.plugins.logging({
  level: 'info',
  format: 'json',
  includePayload: true,
}));
```

Output:
```json
{
  "timestamp": "2024-06-18T12:00:00Z",
  "level": "info",
  "event": "user.created",
  "eventId": "uuid",
  "action": "published",
  "duration": 2.5
}
```

### Metrics Plugin

```typescript
hub.use(hub.plugins.metrics({
  endpoint: 'http://prometheus:9090',
  interval: 60000,
}));
```

Metrics:
- `eventhub_events_published_total`
- `eventhub_events_delivered_total`
- `eventhub_events_failed_total`
- `eventhub_delivery_duration_seconds`

### Retry Plugin

```typescript
hub.use(hub.plugins.retry({
  maxAttempts: 5,
  backoffMs: 1000,
  maxBackoffMs: 30000,
  jitterFactor: 0.1,
}));
```

Strategy: Exponential backoff with jitter
- Attempt 1: 0ms
- Attempt 2: 1000ms
- Attempt 3: 2000ms
- Attempt 4: 4000ms
- Attempt 5: 8000ms

### Signature Plugin

```typescript
hub.use(hub.plugins.signature({
  algorithm: 'sha256',
  headerName: 'x-event-signature',
}));
```

Headers added:
- `X-Event-Signature-SHA256: v1,<signature>`
- `X-Event-Timestamp: 1687274400`

### Rate Limit Plugin

```typescript
hub.use(hub.plugins.rateLimit({
  perSecond: 100,
  perMinute: 5000,
  perHour: 100000,
}));
```

Algorithm: Token bucket
- Allows bursts
- Smooth throttling
- Per-tenant tracking

## Server Adapters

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

### Node.js HTTP

```typescript
import { createHandler } from 'eventhub-sdk/server/node';

const server = http.createServer(createHandler(hub));
server.listen(3000);
```

## Testing

### Mock Hub

```typescript
import { createMockHub } from 'eventhub-sdk/testing';

const hub = createMockHub();

await hub.publish('user.created', { id: '123' });

const events = await hub.getPublishedEvents();
expect(events).toHaveLength(1);
```

### Fixtures

```typescript
import { createFakeEvent, createFakeEnvelope } from 'eventhub-sdk/testing';

const event = createFakeEvent('user.created', {
  id: '123',
  email: 'alice@example.com',
});
```

## Security

### HMAC Signing

All HTTP deliveries are signed:

```typescript
const signature = hmacSignature(event, secret);
// X-Event-Signature-SHA256: v1,<signature>
```

### Signature Verification

Recipients verify webhooks:

```typescript
import { verifySignature } from 'eventhub-sdk/security';

const valid = verifySignature(request, secret);
```

### Timestamp Validation

Prevent replay attacks:

```typescript
const withinWindow = isTimestampValid(
  request.headers['x-event-timestamp'],
  windowSeconds: 300  // 5 minutes
);
```

## Performance

### Targets

| Metric | Target |
|--------|--------|
| Cold start | <50ms |
| Publish latency | <5ms |
| Idle memory | <2MB |
| Bundle size (core) | <40KB |
| Throughput | 100k events/sec |
| P95 latency | <10ms |
| P99 latency | <50ms |

### Optimization Techniques

1. **Zero dependencies in core** - No loading delays
2. **Lazy-loading transports** - Load only what's used
3. **Plugin registration order** - Execute efficiently
4. **Event envelope pooling** - Reuse allocations
5. **Async all the way** - Non-blocking I/O

## Comparison: Event Platform vs EventHub

| Feature | Event Platform | EventHub SDK |
|---------|---|---|
| **Core Packages** | 9 | 1 monolithic |
| **Type Definitions** | 600+ lines | 300 lines |
| **Documentation** | 8000+ lines | 2000 lines |
| **ADRs** | 15 | 6 |
| **Transports** | 6 in roadmap | HTTP, Kafka, MQTT |
| **Features** | Advanced | Essential |
| **Setup Complexity** | High | Low |
| **Learning Curve** | Steep | Gentle |
| **npm Packages** | 9 | 1 |
| **For** | Enterprise | Global Good |

## Migration Path

EventHub SDK is compatible with Event Platform types:

```typescript
// Event Platform code
import { EventEnvelope } from '@eventplatform/core';

// Works with EventHub too
import { EventEnvelope } from 'eventhub-sdk';

// Same types, same behavior
```

## Use EventHub If...

- ✅ You want a simple, lightweight event system
- ✅ You don't need advanced enterprise features
- ✅ You want minimal dependencies
- ✅ You value simplicity over configuration
- ✅ You're building for a global open-source ecosystem

## Use Event Platform If...

- ✅ You need advanced features (12 transports, etc.)
- ✅ You want modular packages per component
- ✅ You require extensive documentation
- ✅ You're building an enterprise platform
- ✅ You need custom adapters everywhere

## Key Differences

### Dependencies
**Event Platform**: Flexible, many adapters  
**EventHub**: Minimal, 0 in core  

### Package Structure
**Event Platform**: 9 separate npm packages  
**EventHub**: 1 package with subpaths  

### Documentation
**Event Platform**: 3000+ lines of architecture docs  
**EventHub**: 1000 lines, examples-focused  

### Learning Curve
**Event Platform**: Steep (architecture-first)  
**EventHub**: Gentle (usage-first)  

### Extensibility
**Event Platform**: Advanced plugin system  
**EventHub**: Simple plugin hooks  

### Target Audience
**Event Platform**: Enterprises, platform teams  
**EventHub**: Developers, open source, global good  

## Summary

EventHub SDK is the **minimized, optimized, democratized version** of Event Platform.

- ✅ Same core concepts
- ✅ Same type safety
- ✅ Same security
- ✅ Simpler structure
- ✅ Fewer dependencies
- ✅ Easier to learn
- ✅ Better for open source
- ✅ Global public good

**Choose EventHub if you value simplicity and accessibility.**  
**Choose Event Platform if you need enterprise features.**

Both are valid, maintained approaches to event delivery.

---

**EventHub SDK: Simple. Secure. Universal. Free.**
