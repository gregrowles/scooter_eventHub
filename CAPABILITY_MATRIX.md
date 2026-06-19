# Capability Matrix

This matrix maps every feature requirement to its responsible package, interfaces, dependencies, and tests.

## Legend
- **Package**: Which package owns the implementation
- **Interfaces**: Core abstractions required
- **Dependencies**: Internal/external dependencies
- **Extension Points**: Where plugins/customization hooks in
- **Tests**: Testing strategy

---

## 1. Event Model & Envelope

| Item | Value |
|------|-------|
| **Feature** | Event envelope with versioning, correlation IDs, metadata, multi-tenancy |
| **Package** | `@eventplatform/core` |
| **Interfaces** | `EventEnvelope<T>`, `EventMetadata`, `EventContext` |
| **Dependencies** | None (pure types) |
| **Extension Points** | Custom metadata serializers in plugin system |
| **Tests** | Unit: envelope creation, serialization, immutability |

---

## 2. Transport Layer Abstraction

| Item | Value |
|------|-------|
| **Feature** | Generic transport interface supporting multiple backends |
| **Package** | `@eventplatform/core` |
| **Interfaces** | `EventTransport<T>`, `DeliveryResult`, `TransportConfig` |
| **Dependencies** | None (pure interfaces) |
| **Extension Points** | Transports implement `EventTransport` interface |
| **Tests** | Contract tests for all transports; ensures compatibility |

---

## 3. HTTP Webhook Transport

| Item | Value |
|------|-------|
| **Feature** | HTTP/HTTPS delivery with retries, signature validation |
| **Package** | `@eventplatform/transport-http` |
| **Interfaces** | `HttpTransportConfig`, `WebhookEndpoint`, `HttpDeliveryResult` |
| **Dependencies** | `@eventplatform/core`, `node:http`, `node:https` |
| **Extension Points** | Custom HTTP client, custom headers, custom URL builders |
| **Tests** | Unit: HTTP requests, signature validation; Integration: mock server |

---

## 4. In-Memory Transport

| Item | Value |
|------|-------|
| **Feature** | Local in-process event delivery for testing/development |
| **Package** | `@eventplatform/transport-memory` |
| **Interfaces** | `MemoryTransportConfig`, `MemoryTransport` |
| **Dependencies** | `@eventplatform/core` |
| **Extension Points** | Custom event filtering, custom delivery simulation |
| **Tests** | Unit: event queue, delivery simulation; Integration: multi-subscriber |

---

## 5. Kafka Transport

| Item | Value |
|------|-------|
| **Feature** | Kafka producer/consumer with topic management |
| **Package** | `@eventplatform/transport-kafka` (future) |
| **Interfaces** | `KafkaTransportConfig`, `KafkaDeliveryResult` |
| **Dependencies** | `@eventplatform/core`, `kafkajs` |
| **Extension Points** | Custom partitioning, custom serializers |
| **Tests** | Integration: testcontainers, contract tests |

---

## 6. Event Dispatcher & Router

| Item | Value |
|------|-------|
| **Feature** | Central dispatcher matching events to handlers via routing patterns |
| **Package** | `@eventplatform/core` |
| **Interfaces** | `EventDispatcher`, `EventRouter`, `RoutingPattern`, `EventHandler<T>` |
| **Dependencies** | None |
| **Extension Points** | Custom routing strategies, custom pattern matchers |
| **Tests** | Unit: wildcard matching (patient.*, *.created, **), hierarchical routing |

---

## 7. Plugin System

| Item | Value |
|------|-------|
| **Feature** | Composable middleware/plugin architecture |
| **Package** | `@eventplatform/core` |
| **Interfaces** | `EventPlugin`, `PluginContext`, `PluginHook`, `PluginManager` |
| **Dependencies** | None |
| **Extension Points** | Hook points: `beforePublish`, `afterPublish`, `beforeDeliver`, `afterDeliver`, `onError`, `onRetry` |
| **Tests** | Unit: plugin loading, hook execution order, error handling |

---

## 8. Retry Engine

| Item | Value |
|------|-------|
| **Feature** | Exponential backoff, linear retry, jitter, max attempts |
| **Package** | `@eventplatform/core` |
| **Interfaces** | `RetryPolicy`, `RetryEngine`, `RetryContext`, `BackoffStrategy` |
| **Dependencies** | None |
| **Extension Points** | Custom backoff algorithms, custom failure detection |
| **Tests** | Unit: backoff calculation, jitter, max attempts; Property: retry behavior |

---

## 9. Signature Validation (HMAC SHA256)

| Item | Value |
|------|-------|
| **Feature** | HMAC SHA256 signing and verification, timestamp validation, replay protection |
| **Package** | `@eventplatform/core` + plugin system |
| **Interfaces** | `SigningStrategy`, `SignatureValidator`, `SigningConfig`, `TimestampValidator` |
| **Dependencies** | `node:crypto` |
| **Extension Points** | Alternative signing algorithms via plugins |
| **Tests** | Unit: signature generation/verification, timestamp validation, replay detection |

---

## 10. Event Storage Adapter

| Item | Value |
|------|-------|
| **Feature** | Abstract storage for events, delivery history, audit logs |
| **Package** | `@eventplatform/core` |
| **Interfaces** | `EventStore`, `DeliveryLog`, `StorageAdapter`, `QueryFilter` |
| **Dependencies** | None (pure interfaces) |
| **Extension Points** | Database implementations (Memory, PostgreSQL, Redis, SQLite, etc.) |
| **Tests** | Contract tests for all storage implementations |

---

## 11. Memory Storage Implementation

| Item | Value |
|------|-------|
| **Feature** | In-memory event/delivery log storage |
| **Package** | `@eventplatform/core` (core provider) |
| **Interfaces** | `MemoryEventStore`, `MemoryDeliveryLog` |
| **Dependencies** | `@eventplatform/core` |
| **Extension Points** | Custom retention policies |
| **Tests** | Unit: CRUD operations, querying, immutability |

---

## 12. Event Registry

| Item | Value |
|------|-------|
| **Feature** | Central registry for event types with versioning/schemas |
| **Package** | `@eventplatform/core` |
| **Interfaces** | `EventRegistry`, `EventSchema`, `EventDefinition` |
| **Dependencies** | None |
| **Extension Points** | Schema validation plugins (Zod, JSON Schema) |
| **Tests** | Unit: register, lookup, version management |

---

## 13. Event Bus (Core Orchestrator)

| Item | Value |
|------|-------|
| **Feature** | Main API: publish, subscribe, configuration, plugin management |
| **Package** | `@eventplatform/core` |
| **Interfaces** | `EventPlatform`, `EventBusConfig`, `PublishOptions`, `SubscribeOptions` |
| **Dependencies** | All core interfaces |
| **Extension Points** | Everything connects here via plugins |
| **Tests** | Integration: full event lifecycle |

---

## 14. Dead Letter Queue (DLQ)

| Item | Value |
|------|-------|
| **Feature** | Permanent failure handling, inspection, replay |
| **Package** | `@eventplatform/core` (with plugin extensions) |
| **Interfaces** | `DeadLetterQueue`, `DeadLetter`, `DLQHandler` |
| **Dependencies** | `@eventplatform/core` storage adapter |
| **Extension Points** | Custom DLQ handlers, alerting integrations |
| **Tests** | Unit: DLQ operations; Integration: failure scenarios |

---

## 15. Replay Engine

| Item | Value |
|------|-------|
| **Feature** | Replay events by time range, type, or custom filter |
| **Package** | `@eventplatform/plugins` (replay plugin) |
| **Interfaces** | `ReplayEngine`, `ReplayFilter`, `ReplayOptions` |
| **Dependencies** | `@eventplatform/core` storage adapter, plugin system |
| **Extension Points** | Custom replay filters, custom replay handlers |
| **Tests** | Integration: replay scenarios, idempotency |

---

## 16. Delivery Tracker

| Item | Value |
|------|-------|
| **Feature** | Monitor delivery status, history, metrics per subscriber |
| **Package** | `@eventplatform/core` (with plugin extensions) |
| **Interfaces** | `DeliveryTracker`, `DeliveryStatus`, `DeliveryMetrics` |
| **Dependencies** | Storage adapter |
| **Extension Points** | Custom status queries, custom metrics |
| **Tests** | Unit: status tracking; Integration: delivery scenarios |

---

## 17. Metrics & Monitoring

| Item | Value |
|------|-------|
| **Feature** | Publish/subscribe counts, latencies, failure rates, OpenTelemetry |
| **Package** | `@eventplatform/plugins` (metrics plugin) |
| **Interfaces** | `MetricsCollector`, `MetricEmitter`, `MetricsConfig` |
| **Dependencies** | `@eventplatform/core` hooks |
| **Extension Points** | Custom metric exporters (Prometheus, Datadog, etc.) |
| **Tests** | Unit: metric collection; Integration: multi-event scenarios |

---

## 18. Logging

| Item | Value |
|------|-------|
| **Feature** | Structured logging with trace/correlation IDs |
| **Package** | `@eventplatform/plugins` (logging plugin) |
| **Interfaces** | `Logger`, `LoggerConfig`, `LogContext` |
| **Dependencies** | None (adapts to console, pino, winston) |
| **Extension Points** | Custom log formatters, custom transports |
| **Tests** | Unit: log formatting; Integration: trace tracking |

---

## 19. Rate Limiting

| Item | Value |
|------|-------|
| **Feature** | Per-subscriber, per-type, global rate limiting |
| **Package** | `@eventplatform/plugins` (rate-limit plugin) |
| **Interfaces** | `RateLimiter`, `RateLimitConfig`, `RateLimitResult` |
| **Dependencies** | Storage adapter for distributed state |
| **Extension Points** | Custom limiting algorithms (token bucket, sliding window) |
| **Tests** | Unit: rate limit calculations; Integration: distributed scenarios |

---

## 20. Server Adapters (Express, Fastify, Hono, Node HTTP)

| Item | Value |
|------|-------|
| **Feature** | HTTP endpoint handlers for incoming webhooks |
| **Package** | `@eventplatform/server` |
| **Interfaces** | `ServerAdapter<T>`, `CreateHandlerOptions`, `VerifySignatureOptions` |
| **Dependencies** | `@eventplatform/core` |
| **Extension Points** | Custom middleware, custom response handlers |
| **Tests** | Integration: each adapter with its server library |

---

## 21. React Hooks

| Item | Value |
|------|-------|
| **Feature** | useEventPlatform, usePublisher, useSubscriber, useEventHistory, etc. |
| **Package** | `@eventplatform/react` |
| **Interfaces** | React hooks + TypeScript overloads |
| **Dependencies** | `@eventplatform/core`, `react` |
| **Extension Points** | Custom hooks via context |
| **Tests** | Unit: hook behavior; Integration: with React components |

---

## 22. Testing Utilities

| Item | Value |
|------|-------|
| **Feature** | Mock server, fake events, event recording, fixtures |
| **Package** | `@eventplatform/testing` |
| **Interfaces** | `MockServer`, `EventFixture`, `EventRecorder`, `FakeEventGenerator` |
| **Dependencies** | `@eventplatform/core`, `@eventplatform/transport-memory` |
| **Extension Points** | Custom generators, custom fixtures |
| **Tests** | Examples in documentation |

---

## 23. CLI Tool

| Item | Value |
|------|-------|
| **Feature** | listen, replay, publish, inspect, verify, logs, doctor, benchmark, mock, test, generate-secret |
| **Package** | `@eventplatform/cli` |
| **Interfaces** | Command definitions, CLI config |
| **Dependencies** | All core packages + dev dependencies |
| **Extension Points** | Custom commands via plugins |
| **Tests** | Integration: CLI commands, help text |

---

## 24. Schema Validation (Zod, JSON Schema)

| Item | Value |
|------|-------|
| **Feature** | Optional runtime validation, compile-time typing |
| **Package** | `@eventplatform/core` (plugin extensibility) |
| **Interfaces** | `SchemaValidator`, `ValidationResult` |
| **Dependencies** | None (pure interfaces); Zod/JSON Schema for implementations |
| **Extension Points** | New validators via plugins |
| **Tests** | Unit: validation logic; Integration: type safety |

---

## 25. Multi-Tenancy Support

| Item | Value |
|------|-------|
| **Feature** | Tenant isolation, per-tenant event routing, storage isolation |
| **Package** | `@eventplatform/core` |
| **Interfaces** | Enhanced with `tenantId` throughout |
| **Dependencies** | Storage adapter support |
| **Extension Points** | Custom tenant resolution |
| **Tests** | Integration: tenant isolation scenarios |

---

## 26. Cloud-Native Features

| Item | Value |
|------|-------|
| **Feature** | Circuit breakers, bulkheads, health checks, graceful shutdown, backpressure |
| **Package** | `@eventplatform/core` + plugins |
| **Interfaces** | `HealthCheck`, `CircuitBreaker`, `GracefulShutdown`, `Backpressure` |
| **Dependencies** | Storage adapter for distributed state (circuit breaker) |
| **Extension Points** | Custom health checks, custom shutdown hooks |
| **Tests** | Integration: chaos engineering, load testing |

---

## 27. Security Features

| Item | Value |
|------|-------|
| **Feature** | Secret rotation, nonce validation, IP allow lists, timestamp validation |
| **Package** | `@eventplatform/core` (plugin system for enhancements) |
| **Interfaces** | `SecurityConfig`, `SecretManager`, `IpAllowList` |
| **Dependencies** | None (pure interfaces) |
| **Extension Points** | Custom secret managers, custom validators |
| **Tests** | Security: signature spoofing, replay attacks, clock skew |

---

## 28. Idempotency & Delivery Guarantees

| Item | Value |
|------|-------|
| **Feature** | At-least-once, at-most-once, best-effort delivery semantics |
| **Package** | `@eventplatform/core` (configurable) |
| **Interfaces** | `DeliveryGuarantee`, `IdempotencyKey`, `IdempotencyStore` |
| **Dependencies** | Storage adapter for idempotency |
| **Extension Points** | Custom idempotency strategies |
| **Tests** | Integration: duplicate detection, ordering |

---

## 29. Event Versioning & Migration

| Item | Value |
|------|-------|
| **Feature** | Schema versioning, event upcasting, backwards compatibility |
| **Package** | `@eventplatform/core` |
| **Interfaces** | `EventVersion`, `EventUpcaster`, `SchemaEvolution` |
| **Dependencies** | Schema validator implementations |
| **Extension Points** | Custom upcastors, custom migration strategies |
| **Tests** | Integration: versioned event scenarios |

---

## 30. Distributed Tracing & Observability

| Item | Value |
|------|-------|
| **Feature** | Trace/span generation, correlation IDs, OpenTelemetry support |
| **Package** | `@eventplatform/plugins` (observability plugin) |
| **Interfaces** | `TracingConfig`, `SpanContext`, `TraceEmitter` |
| **Dependencies** | `@opentelemetry/api` (peer dependency) |
| **Extension Points** | Custom trace exporters, custom span attributes |
| **Tests** | Integration: trace propagation across services |

---

## Summary by Package

### `@eventplatform/core`
Core abstractions, dispatcher, router, plugin system, retry engine, signature validation, event storage adapter, event registry, event bus, DLQ, delivery tracker.

### `@eventplatform/transport-http`
HTTP webhook transport with signature validation and retries.

### `@eventplatform/transport-memory`
In-memory transport for testing and local development.

### `@eventplatform/transport-kafka`
Kafka producer/consumer transport (future).

### `@eventplatform/plugins`
Replay plugin, metrics plugin, logging plugin, rate-limiting plugin, observability plugin, audit plugin, signature plugin.

### `@eventplatform/server`
Express, Fastify, Hono, Node HTTP adapters.

### `@eventplatform/react`
React hooks and context providers.

### `@eventplatform/testing`
Mock server, event fixtures, test utilities.

### `@eventplatform/cli`
Developer CLI with all commands.

### `@eventplatform/examples`
Complete working examples.

---

## Test Coverage Goals

- **Unit Tests**: > 90% line coverage
- **Integration Tests**: All major workflows
- **Contract Tests**: All transport implementations
- **Security Tests**: Signature validation, replay protection
- **Performance Tests**: Benchmark critical paths
- **Property Tests**: Routing, retry logic

Total test count: **100+ tests** across all packages.
