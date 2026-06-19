# Architecture Decision Records (ADRs)

## ADR-001: Hexagonal Architecture (Ports & Adapters)

**Date**: June 2026

### Problem
The SDK must support multiple transport mechanisms (HTTP, Kafka, MQTT, WebSockets, etc.) while maintaining a cohesive, testable core business logic. The core cannot depend on implementation details of any specific transport.

### Constraints
- Core logic must be transport-agnostic
- New transports should require minimal code
- Testing must be possible in isolation
- Plugins must work across all transports

### Alternatives
1. **Monolithic architecture** - Single codebase with if/else for transports (rejected: not scalable)
2. **Layered architecture** - Horizontal layers (rejected: creates tight coupling)
3. **Microservices** - Each transport is a separate service (rejected: overkill for SDK)
4. **Hexagonal architecture** - Core interfaces with pluggable adapters (selected)

### Decision
Implement strict hexagonal architecture with:
- **Core**: Pure interfaces and business logic
- **Ports**: Abstract interfaces (`EventTransport`, `EventStore`, `SigningStrategy`)
- **Adapters**: Concrete implementations (`HttpTransport`, `KafkaTransport`, etc.)

Core depends only on interfaces, never implementations.

### Trade-offs
- **Benefit**: Maximum flexibility and testability
- **Benefit**: Easy to add new transports
- **Benefit**: No circular dependencies
- **Cost**: More files and abstraction layers
- **Cost**: Requires discipline in maintaining boundaries

### Long-term Implications
This enables the platform to evolve into a mature, multi-transport ecosystem. Each transport can be independently versioned and released.

---

## ADR-002: Functional Programming & Composition Over Classes

**Date**: June 2026

### Problem
JavaScript class hierarchies are difficult to test, extend, and maintain. We want to maximize code reuse while maintaining type safety.

### Alternatives
1. **Class-based OOP** - Inheritance hierarchies (rejected: fragile base class problem)
2. **Functional composition** - Functions and composition (selected)
3. **Hybrid approach** - Mix of both (rejected: inconsistent)

### Decision
Prefer:
- Pure functions over methods
- Composition over inheritance
- Immutable data structures
- Dependency injection via function parameters

Example:
```typescript
// BAD: Class with inheritance
class BaseTransport { /* ... */ }
class HttpTransport extends BaseTransport { /* ... */ }

// GOOD: Composition
type HttpTransport = EventTransport; // Satisfies interface
const createHttpTransport = (config: HttpConfig): HttpTransport => { /* ... */ };
```

### Trade-offs
- **Benefit**: Easier to test (pure functions)
- **Benefit**: Simpler to reason about
- **Benefit**: Better tree-shaking
- **Cost**: More boilerplate initially
- **Cost**: Different from some developers' experience

### Long-term Implications
Enables cleaner, more maintainable code as complexity grows. Easier to understand data flow.

---

## ADR-003: Plugin System as Core Extension Mechanism

**Date**: June 2026

### Problem
Features like logging, metrics, retry, signatures, and replay are orthogonal to core event delivery. Adding them as first-class code creates bloat and tight coupling.

### Alternatives
1. **Everything hardcoded** - All features in core (rejected: monolithic)
2. **Separate packages** - No plugin system, manual integration (rejected: not composable)
3. **Plugin system** - Extensibility via hooks (selected)
4. **Decorator pattern** - Wrapping the core (rejected: limited composition)

### Decision
Implement a **hook-based plugin system** with defined hook points:
- `beforePublish`: Inspect/modify before publishing
- `afterPublish`: Log, meter after publish
- `beforeDeliver`: Pre-delivery checks
- `afterDeliver`: Metrics, logging, retry logic
- `onError`: Error handling, dead lettering
- `onRetry`: Retry notifications

Plugins are composable and execute in order.

### Trade-offs
- **Benefit**: Core remains small
- **Benefit**: Plugins can be developed independently
- **Benefit**: Users only load plugins they need
- **Cost**: Hook ordering matters (must document)
- **Cost**: Plugins can have side effects

### Long-term Implications
Enables a rich ecosystem of community plugins. Core stays <40KB.

---

## ADR-004: Event Envelope as Universal Event Type

**Date**: June 2026

### Problem
Different transports and handlers need different event representations. We need a universal format that works across all of them.

### Alternatives
1. **Transport-specific events** - Each transport defines its own (rejected: not portable)
2. **Single event envelope** - Universal format (selected)
3. **Protocol buffers** - Binary format (rejected: adds dependency)

### Decision
All events in the platform are wrapped in an `EventEnvelope<T>`:

```typescript
interface EventEnvelope<T> {
  id: UUID;
  type: string;
  version: number;
  timestamp: Date;
  source: string;
  correlationId: UUID;
  causationId?: UUID;
  tenantId?: string;
  schemaVersion: number;
  payload: T;
  metadata: Record<string, unknown>;
}
```

This is:
- **Immutable** - Once created, never modified
- **Versioned** - `version` tracks schema changes
- **Traceable** - Correlation IDs for debugging
- **Portable** - Works across all transports

### Trade-offs
- **Benefit**: Consistent across entire platform
- **Benefit**: Built-in for tracing/debugging
- **Benefit**: Supports event sourcing patterns
- **Cost**: Small overhead per event (~400 bytes)

### Long-term Implications
This single format enables cross-service tracing, replay, and auditing.

---

## ADR-005: UUID Branding for Type Safety

**Date**: June 2026

### Problem
UUIDs are strings, so `correlationId: string` is indistinguishable from `name: string`. This leads to subtle bugs.

### Decision
Use branded types:

```typescript
type UUID = string & { readonly __brand: 'UUID' };

function brandUUID(id: string): UUID {
  return id as UUID;
}
```

This provides compile-time type safety without runtime overhead.

### Trade-offs
- **Benefit**: Type-safe UUIDs at compile time
- **Benefit**: Zero runtime cost
- **Cost**: Slight verbosity in usage

---

## ADR-006: Async/Await Throughout

**Date**: June 2026

### Problem
Event delivery is inherently asynchronous. Callbacks and promises can lead to complex control flow.

### Decision
Use async/await exclusively:
- All I/O operations return promises
- Handlers are async functions
- Plugins use async/await

Example:
```typescript
const handler = async (event: EventEnvelope<UserCreated>) => {
  const user = await db.users.findById(event.payload.userId);
  // ...
};
```

### Trade-offs
- **Benefit**: Familiar to modern JavaScript developers
- **Benefit**: Cleaner error handling (try/catch)
- **Cost**: Requires Node 12+ (acceptable baseline)

---

## ADR-007: TypeScript Strict Mode, No `any`

**Date**: June 2026

### Problem
`any` types defeat type checking and lead to runtime errors. Strict mode catches many issues at compile time.

### Decision
- TypeScript 5.3+ with strict mode enabled
- Zero `any` types allowed (eslint rule enforces)
- 100% of public API documented with JSDoc
- Generics used for type-safe abstractions

### Trade-offs
- **Benefit**: Catch errors at compile time
- **Benefit**: Self-documenting code
- **Benefit**: Better IDE support
- **Cost**: More verbose initially
- **Cost**: Learning curve for generics

### Long-term Implications
This is non-negotiable for a production SDK. Enables safe refactoring and evolution.

---

## ADR-008: pnpm Monorepo with Workspace

**Date**: June 2026

### Problem
The SDK has multiple packages (core, plugins, adapters, CLI, React) that need independent versioning but tight integration.

### Alternatives
1. **Single package** - Everything in one package.json (rejected: not modular)
2. **npm/Yarn monorepo** - Workspaces with npm (selected but with pnpm)
3. **Lerna** - Build tool for monorepos (rejected: added complexity)
4. **pnpm workspaces** - Faster, stricter than npm (selected)

### Decision
Use pnpm workspaces with:
- Each package has its own package.json, tsconfig
- Shared root configuration for build tools
- Version management via changesets (future)
- Each package independently versioned

This allows:
- Users to install just `@eventplatform/core`
- Users to install just `@eventplatform/react`
- Community contributors to modify only affected packages

### Trade-offs
- **Benefit**: Granular dependency management
- **Benefit**: Each package independently versionable
- **Benefit**: Faster pnpm installation
- **Cost**: Requires pnpm, not npm
- **Cost**: More complex CI/CD setup

---

## ADR-009: ESM-Only Distribution

**Date**: June 2026

### Problem
CommonJS is legacy. Modern JavaScript tooling expects ESM. Supporting both adds complexity.

### Decision
- Ship only ES modules
- Target ES2020 (2015+ features)
- tree-shakable exports
- No UMD/IIFE builds

Package.json exports:

```json
{
  "exports": {
    ".": {
      "import": "./dist/index.js",
      "types": "./dist/index.d.ts"
    },
    "./plugins": {
      "import": "./dist/plugins/index.js",
      "types": "./dist/plugins/index.d.ts"
    }
  }
}
```

### Trade-offs
- **Benefit**: Smaller bundle
- **Benefit**: Better tree-shaking
- **Benefit**: Simpler tooling
- **Cost**: Drops Node <12 support (already done anyway)
- **Cost**: Requires bundler aware of ESM (standard now)

### Long-term Implications
Aligns with modern JavaScript ecosystem. All major frameworks/bundlers support ESM natively.

---

## ADR-010: Dependency Injection for Configuration

**Date**: June 2026

### Problem
Hardcoded dependencies (database, logger) make code hard to test and configure.

### Decision
All external dependencies are injected:

```typescript
type CreateEventPlatformOptions = {
  transport: EventTransport;
  signing?: SigningStrategy;
  storage?: EventStore;
  retries?: RetryPolicy;
};

export const createEventPlatform = (config: CreateEventPlatformOptions): EventPlatform => {
  // Implementation uses config.*
};
```

No global state, no singletons.

### Trade-offs
- **Benefit**: Easy to test (mock injected dependencies)
- **Benefit**: Easy to configure (compose at startup)
- **Benefit**: No global state
- **Cost**: More configuration code required
- **Cost**: Requires discipline

---

## ADR-011: Immutable Event Envelopes

**Date**: June 2026

### Problem
Mutable events can be modified accidentally, leading to subtle bugs and debugging challenges.

### Decision
`EventEnvelope` and related types use `readonly` properties:

```typescript
interface EventEnvelope<T> {
  readonly id: UUID;
  readonly type: string;
  readonly timestamp: Date;
  readonly payload: T;
  readonly metadata: Record<string, unknown>;
}
```

When modification is needed, create a new envelope:

```typescript
const newEvent = {
  ...oldEvent,
  metadata: { ...oldEvent.metadata, newKey: newValue },
};
```

### Trade-offs
- **Benefit**: Prevents accidental mutations
- **Benefit**: Enables easier distributed tracing
- **Benefit**: Better for event sourcing
- **Cost**: Slight verbose when modifying
- **Cost**: Requires discipline in plugins

---

## ADR-012: Wildcard Pattern Matching for Event Routing

**Date**: June 2026

### Problem
Event subscriptions need flexible pattern matching to avoid handler explosion.

### Decision
Support three wildcard patterns:
- `*` - Match one segment (e.g., `patient.*` matches `patient.created`, not `patient.details.updated`)
- `**` - Match zero or more segments (matches everything)
- Exact match - No wildcards

Examples:
- `patient.created` - Exact match
- `patient.*` - Any patient event
- `*.created` - Any created event
- `v1.patient.*` - Patient events in v1 namespace
- `**` - All events

Implemented as simple string comparison with wildcard expansion.

### Trade-offs
- **Benefit**: Simple to understand
- **Benefit**: Fast matching algorithm
- **Benefit**: Familiar to developers (glob patterns)
- **Cost**: No regex patterns (intentional simplicity)

---

## ADR-013: Storage Adapter Pattern

**Date**: June 2026

### Problem
Events may be stored in different systems (memory, PostgreSQL, Redis, files). Coupling to one system reduces flexibility.

### Decision
Define `EventStore` interface:

```typescript
interface EventStore {
  storeEvent<T>(event: EventEnvelope<T>): Promise<void>;
  getEvent<T = unknown>(id: UUID): Promise<EventEnvelope<T> | undefined>;
  queryEvents(filter: QueryFilter): Promise<EventEnvelope[]>;
  deleteEvent(id: UUID): Promise<void>;
}
```

Provide implementations:
- `MemoryEventStore` (default, testing)
- `PostgresEventStore` (future)
- `RedisEventStore` (future)
- Users can implement custom storage

### Trade-offs
- **Benefit**: Flexible storage options
- **Benefit**: Easy to test with memory storage
- **Benefit**: Can migrate storage systems
- **Cost**: More code for each adapter
- **Cost**: Requires contract testing

---

## ADR-014: Retry Policy Abstraction

**Date**: June 2026

### Problem
Delivery may fail temporarily. Different scenarios need different retry strategies.

### Decision
Retry logic is abstracted:

```typescript
interface RetryPolicy {
  maxAttempts: number;
  backoffStrategy: 'exponential' | 'linear' | 'fixed';
  initialDelayMs: number;
  maxDelayMs: number;
  jitter?: boolean;
  jitterFactor?: number;
}
```

Core provides calculation, transports implement the actual retry mechanism.

Policies:
- **Exponential**: 1s, 2s, 4s, 8s... (with max)
- **Linear**: 1s, 2s, 3s, 4s...
- **Fixed**: Always 1s

Optional jitter prevents thundering herd.

### Trade-offs
- **Benefit**: Flexible retry strategies
- **Benefit**: Configurable per subscription
- **Benefit**: Prevents cascading failures
- **Cost**: More complex to reason about
- **Cost**: Requires careful tuning

---

## ADR-015: Plugin Hooks as Only Extension Point

**Date**: June 2026

### Problem
Different plugins need to hook into different parts of the event lifecycle.

### Decision
Define fixed hook points:
1. `beforePublish` - Intercept before delivery
2. `afterPublish` - After delivery attempt
3. `beforeDeliver` - Before each transport delivery
4. `afterDeliver` - After transport delivery
5. `onError` - On any error
6. `onRetry` - On retry
7. `onSuccess` - On successful delivery
8. `onDLQ` - When dead-lettered

Plugins implement `EventPlugin` interface and register handlers for hooks they care about.

Hooks execute in registration order (FIFO).

### Trade-offs
- **Benefit**: Single extension mechanism
- **Benefit**: Composable plugins
- **Benefit**: Well-defined lifecycle
- **Cost**: Hook ordering matters
- **Cost**: Can't insert hooks at arbitrary points

---

## Summary

These ADRs establish:
1. **Hexagonal architecture** - Clean boundaries
2. **Functional composition** - Testable code
3. **Plugin system** - Extensible without core bloat
4. **Type safety** - No `any`, strict mode
5. **Immutability** - Prevent subtle bugs
6. **Async/await** - Modern async patterns
7. **ESM distribution** - Modern tooling
8. **Dependency injection** - Testable, configurable
9. **Abstractions** - Transport, storage, retry, validation

Together, these decisions create a **maintainable, extensible, production-grade** event platform SDK.
