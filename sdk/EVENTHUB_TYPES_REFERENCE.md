# EventHub Architecture & TypeScript Reference

**Complete type definitions, interfaces, and architectural patterns for EventHub integration.**

---

## Table of Contents

1. [Core Type Definitions](#core-type-definitions)
2. [Context System](#context-system)
3. [Presence System](#presence-system)
4. [Metadata System](#metadata-system)
5. [Plugin System](#plugin-system)
6. [Configuration Types](#configuration-types)
7. [Event Models](#event-models)
8. [Architecture Patterns](#architecture-patterns)
9. [Deployment Topologies](#deployment-topologies)

---

## Core Type Definitions

### Universal Event Model

```typescript
/**
 * UUID branded type for compile-time safety
 * Ensures UUID values can't be mixed with regular strings
 */
export type UUID = string & { readonly __brand: 'UUID' };

/**
 * Factory to create branded UUID
 */
export const createUUID = (value: string): UUID => {
  return value as UUID;
};

/**
 * Unique event envelope used across all transports
 */
export interface EventEnvelope<T = unknown> {
  /** Unique event identifier */
  id: UUID;
  
  /** Event type (e.g., "user.created", "presence.joined") */
  type: string;
  
  /** Schema version for payload evolution */
  version: number;
  
  /** When event occurred */
  timestamp: Date;
  
  /** Service that generated this event */
  source: string;
  
  /** For distributed tracing: groups related events */
  correlationId: UUID;
  
  /** Causation link: event that caused this one */
  causationId?: UUID;
  
  /** Multi-tenant support */
  tenantId?: string;
  
  /** Payload schema version */
  schemaVersion: number;
  
  /** Event data */
  payload: T;
  
  /** Arbitrary metadata */
  metadata: Record<string, unknown>;
}
```

### Identity Types

```typescript
/**
 * Unique identifier for a user in the system
 */
export type UserId = string & { readonly __brand: 'UserId' };

/**
 * Unique identifier for a context
 */
export type ContextId = string & { readonly __brand: 'ContextId' };

/**
 * Unique identifier for a session
 */
export type SessionId = string & { readonly __brand: 'SessionId' };

export const createUserId = (value: string): UserId => value as UserId;
export const createContextId = (value: string): ContextId => value as ContextId;
export const createSessionId = (value: string): SessionId => value as SessionId;
```

---

## Context System

### Context Definitions

```typescript
/**
 * Supported context types
 */
export enum ContextType {
  PAGE = 'page',
  REPORT = 'report',
  DASHBOARD = 'dashboard',
  RECORD = 'record',
  DATASET = 'dataset',
  ORGANISATION_UNIT = 'organisation-unit',
  MAP = 'map',
  CHART = 'chart',
  COLLABORATION = 'collaboration',
  CUSTOM = 'custom',
}

/**
 * Identifies a logical location in the application
 */
export interface Context {
  /** Context type identifier */
  type: ContextType | string;
  
  /** Unique identifier for this specific context instance */
  identity: ContextId;
  
  /** Application-specific namespace */
  namespace: string;
  
  /** Additional metadata */
  metadata?: Record<string, unknown>;
  
  /** When context was created */
  createdAt: Date;
}

/**
 * Configuration for how contexts are matched
 */
export type ContextMatchingStrategy = 
  | 'exact'
  | 'partial'
  | 'wildcard'
  | 'weighted'
  | 'custom';

export interface ContextMatchingConfig {
  /** Matching strategy to use */
  strategy: ContextMatchingStrategy;
  
  /** Fields to use for partial matching */
  fields?: string[];
  
  /** Glob pattern for wildcard matching */
  pattern?: string;
  
  /** Weighted fields for weighted matching */
  weights?: Record<string, number>;
  
  /** Score threshold for weighted matching */
  threshold?: number;
  
  /** Custom matching function */
  matcher?: (current: unknown, previous: unknown, options?: MatcherOptions) => boolean;
  
  /** Case sensitivity ('strict' or 'relaxed') */
  sensitivity?: 'strict' | 'relaxed';
}

export interface MatcherOptions {
  user: UserInfo;
  context: Context;
  previousContext?: Context;
}

/**
 * Configuration for a context type
 */
export interface ContextConfig {
  /** Display name */
  name: string;
  
  /** Context type identifier */
  type: ContextType | string;
  
  /** Matching configuration */
  matching: ContextMatchingConfig;
  
  /** How long before context expires (ms) */
  expiration?: number;
  
  /** Maximum concurrent users in context */
  maxUsers?: number;
  
  /** Visibility level */
  visibility?: 'public' | 'authenticated' | 'private';
  
  /** Authorization checks */
  authorization?: {
    join: (user: UserInfo, context: Context) => Promise<boolean>;
    list: (user: UserInfo, context: Context) => Promise<boolean>;
    see: (viewer: UserInfo, target: Presence) => Promise<boolean>;
  };
}

/**
 * Context creation parameters
 */
export interface ContextParams {
  type: ContextType | string;
  data?: unknown;
  metadata?: Record<string, unknown>;
}

/**
 * Represents a user in a context
 */
export interface ContextUser {
  userId: UserId;
  joinedAt: Date;
  lastActivity: Date;
  metadata: RuntimeMetadata;
}

/**
 * Snapshot of users in a context
 */
export interface ContextSnapshot {
  contextId: ContextId;
  contextType: string;
  users: ContextUser[];
  createdAt: Date;
  userCount: number;
}
```

### Context Query Types

```typescript
/**
 * Query for finding contexts
 */
export interface ContextQuery {
  type?: string;
  namespace?: string;
  limit?: number;
  offset?: number;
  sort?: 'createdAt' | 'userCount';
  direction?: 'asc' | 'desc';
}

/**
 * Result of context query
 */
export interface ContextQueryResult {
  contexts: Context[];
  total: number;
  limit: number;
  offset: number;
}

/**
 * Statistics about a context
 */
export interface ContextStats {
  contextId: ContextId;
  userCount: number;
  activeUserCount: number;
  inactiveUserCount: number;
  joinCount: number;  // Total joins (including re-joins)
  leaveCount: number; // Total leaves
  averageDuration: number;  // ms
  createdAt: Date;
}
```

---

## Presence System

### Core Presence Types

```typescript
/**
 * Activity status of a user
 */
export type ActivityStatus = 
  | 'editing'
  | 'viewing'
  | 'idle'
  | 'typing'
  | 'away'
  | 'offline'
  | string;

/**
 * User role in the system
 */
export type UserRole = 
  | 'editor'
  | 'viewer'
  | 'admin'
  | 'guest'
  | string;

/**
 * Represents a user's current presence in a context
 */
export interface Presence {
  /** Unique presence ID */
  id: UUID;
  
  /** User ID */
  userId: UserId;
  
  /** Context where user is present */
  context: Context;
  
  /** User's metadata in this context */
  metadata: RuntimeMetadata;
  
  /** When user joined */
  joinedAt: Date;
  
  /** Last activity timestamp */
  lastActivity: Date;
  
  /** Is user currently active? */
  isActive: boolean;
  
  /** Session ID */
  sessionId: SessionId;
}

/**
 * Event fired when user joins context
 */
export interface PresenceJoinedEvent {
  eventType: 'presence.joined';
  presence: Presence;
  timestamp: Date;
  otherUsersInContext: Presence[];
}

/**
 * Event fired when user leaves context
 */
export interface PresenceLeftEvent {
  eventType: 'presence.left';
  userId: UserId;
  contextId: ContextId;
  timestamp: Date;
}

/**
 * Event fired when user metadata changes
 */
export interface PresenceUpdatedEvent {
  eventType: 'presence.updated';
  presence: Presence;
  changedFields: string[];
  timestamp: Date;
}

/**
 * Event fired when user becomes active
 */
export interface PresenceActiveEvent {
  eventType: 'presence.active';
  presence: Presence;
  timestamp: Date;
}

/**
 * Event fired when user becomes inactive
 */
export interface PresenceInactiveEvent {
  eventType: 'presence.inactive';
  presence: Presence;
  timestamp: Date;
}

/**
 * All presence events
 */
export type PresenceEvent = 
  | PresenceJoinedEvent
  | PresenceLeftEvent
  | PresenceUpdatedEvent
  | PresenceActiveEvent
  | PresenceInactiveEvent;
```

### Presence Query Types

```typescript
/**
 * Query for finding presence
 */
export interface PresenceQuery {
  contextId?: ContextId;
  userId?: UserId;
  isActive?: boolean;
  role?: UserRole;
  limit?: number;
  offset?: number;
}

/**
 * Statistics about presence
 */
export interface PresenceStats {
  totalUsers: number;
  activeUsers: number;
  inactiveUsers: number;
  contexts: number;
  averageUsersPerContext: number;
  timestamp: Date;
}

/**
 * Presence report for a specific context
 */
export interface ContextPresenceReport {
  contextId: ContextId;
  contextType: string;
  totalUsers: number;
  users: {
    userId: UserId;
    displayName: string;
    role: UserRole;
    activity: ActivityStatus;
    joinedAt: Date;
    lastActivity: Date;
  }[];
  snapshot: Date;
}
```

---

## Metadata System

### Runtime Metadata

```typescript
/**
 * Metadata published by a user within a context
 */
export interface RuntimeMetadata {
  // Identity
  userId: UserId;
  displayName: string;
  
  // Role and permissions
  role: UserRole;
  isReadOnly?: boolean;
  permissions?: string[];
  
  // Activity state
  activity: ActivityStatus;
  isActive?: boolean;
  lastActivity?: Date;
  
  // Interaction state
  selection?: string;
  isTyping?: boolean;
  
  // Viewport and positioning (optional)
  viewport?: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  
  // Cursor position (for collaboration)
  cursorPosition?: {
    x: number;
    y: number;
    line?: number;
    column?: number;
  };
  
  // Localization
  language?: string;
  timezone?: string;
  
  // Organization context
  organisation?: string;
  department?: string;
  team?: string;
  
  // Presence indicators
  avatar?: string;
  color?: string;
  
  // Application-specific custom data
  customData?: Record<string, unknown>;
  
  // Timestamps
  createdAt?: Date;
  updatedAt?: Date;
}

/**
 * Metadata update partial (all fields optional)
 */
export type MetadataUpdate = Partial<RuntimeMetadata>;

/**
 * Metadata provider that automatically updates fields
 */
export interface MetadataProvider {
  /** Field key this provider manages */
  key: keyof RuntimeMetadata;
  
  /** Get current value */
  get: () => Promise<unknown> | unknown;
  
  /** How often to update (ms) */
  updateInterval?: number;
  
  /** Debounce time (ms) - don't send updates more frequently than this */
  debounce?: number;
  
  /** Determine if value actually changed */
  shouldUpdate?: (previous: unknown, current: unknown) => boolean;
  
  /** Error handler */
  onError?: (error: Error) => void;
}

/**
 * Configuration for metadata providers
 */
export interface MetadataProviderConfig extends MetadataProvider {
  enabled?: boolean;
  priority?: number;  // Higher priority runs first
}

/**
 * Metadata sent to server
 */
export interface MetadataPayload {
  userId: UserId;
  contextId: ContextId;
  metadata: RuntimeMetadata;
  timestamp: Date;
  checksum?: string;  // For deduplication
}

/**
 * Metadata history entry
 */
export interface MetadataHistoryEntry {
  timestamp: Date;
  metadata: RuntimeMetadata;
  changes: string[];
}

/**
 * Metadata snapshot
 */
export interface MetadataSnapshot {
  userId: UserId;
  metadata: RuntimeMetadata;
  timestamp: Date;
}
```

### Computed Metadata

```typescript
/**
 * Metadata that's computed from application state
 */
export interface ComputedMetadata {
  activity: ActivityStatus;
  isActive: boolean;
  viewport: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  selection?: string;
  customData: Record<string, unknown>;
}

/**
 * Function to compute metadata
 */
export type MetadataComputer = () => ComputedMetadata | Promise<ComputedMetadata>;
```

---

## Plugin System

### Plugin Types

```typescript
/**
 * Hook points in EventHub lifecycle
 */
export enum PluginHook {
  // Connection lifecycle
  BEFORE_CONNECT = 'beforeConnect',
  AFTER_CONNECT = 'afterConnect',
  BEFORE_DISCONNECT = 'beforeDisconnect',
  AFTER_DISCONNECT = 'afterDisconnect',
  
  // Context lifecycle
  BEFORE_JOIN_CONTEXT = 'beforeJoinContext',
  AFTER_JOIN_CONTEXT = 'afterJoinContext',
  BEFORE_LEAVE_CONTEXT = 'beforeLeaveContext',
  AFTER_LEAVE_CONTEXT = 'afterLeaveContext',
  
  // Presence lifecycle
  BEFORE_PUBLISH_PRESENCE = 'beforePublishPresence',
  AFTER_PUBLISH_PRESENCE = 'afterPublishPresence',
  BEFORE_RECEIVE_PRESENCE = 'beforeReceivePresence',
  AFTER_RECEIVE_PRESENCE = 'afterReceivePresence',
  
  // Metadata
  BEFORE_METADATA_UPDATE = 'beforeMetadataUpdate',
  AFTER_METADATA_UPDATE = 'afterMetadataUpdate',
  
  // Events
  ON_PRESENCE_JOINED = 'onPresenceJoined',
  ON_PRESENCE_LEFT = 'onPresenceLeft',
  ON_ERROR = 'onError',
}

/**
 * Context passed to plugin hooks
 */
export interface PluginContext {
  config: EventHubConfig;
  logger: Logger;
  storage: StorageProvider;
  metrics: MetricsCollector;
  user: UserInfo;
}

/**
 * Plugin handler function
 */
export type PluginHandler = (data: unknown, context: PluginContext) => Promise<unknown> | unknown;

/**
 * EventHub plugin interface
 */
export interface EventHubPlugin {
  name: string;
  version: string;
  
  /** Initialize plugin */
  initialize?: (context: PluginContext) => Promise<void>;
  
  /** Shutdown plugin */
  shutdown?: () => Promise<void>;
  
  /** Register hook handler */
  on: (hook: PluginHook | string, handler: PluginHandler) => void;
  
  /** Unregister hook handler */
  off?: (hook: PluginHook | string, handler: PluginHandler) => void;
}

/**
 * Built-in plugins
 */
export interface BuiltInPlugins {
  logging: (options: LoggingPluginOptions) => EventHubPlugin;
  metrics: (options: MetricsPluginOptions) => EventHubPlugin;
  retry: (options: RetryPluginOptions) => EventHubPlugin;
  encryption: (options: EncryptionPluginOptions) => EventHubPlugin;
  audit: (options: AuditPluginOptions) => EventHubPlugin;
}

export interface LoggingPluginOptions {
  level?: 'debug' | 'info' | 'warn' | 'error';
  format?: 'json' | 'text';
  destination?: 'console' | 'file' | 'service';
}

export interface MetricsPluginOptions {
  enabled?: boolean;
  interval?: number;
  exportTo?: 'prometheus' | 'cloudwatch' | 'datadog';
}

export interface RetryPluginOptions {
  maxAttempts?: number;
  backoffMs?: number;
  maxBackoffMs?: number;
  jitterFactor?: number;
}

export interface EncryptionPluginOptions {
  algorithm?: 'aes-256-cbc' | 'aes-256-gcm';
  keyProvider?: () => Promise<string>;
}

export interface AuditPluginOptions {
  logAll?: boolean;
  includeMetadata?: boolean;
  destination?: string;
}
```

---

## Configuration Types

### Main Configuration

```typescript
/**
 * Complete EventHub configuration
 */
export interface EventHubConfig {
  // Connection
  url: string;
  token: () => Promise<string> | string;
  reconnect?: boolean;
  reconnectDelay?: number;
  reconnectMaxDelay?: number;
  reconnectAttempts?: number;
  
  // Presence timing
  presenceUpdateInterval?: number;    // ms between updates
  presenceExpiration?: number;         // ms before marking inactive
  heartbeatInterval?: number;          // ms between heartbeats
  inactivityTimeout?: number;          // ms before marking away
  
  // Context configuration
  contexts?: ContextConfig[];
  defaultContext?: string;
  
  // Metadata
  metadata?: Partial<RuntimeMetadata>;
  metadataProviders?: MetadataProviderConfig[];
  metadataUpdateInterval?: number;
  
  // Storage
  storage?: StorageProvider;
  
  // Authentication
  auth?: AuthProvider;
  
  // Plugins
  plugins?: EventHubPlugin[];
  
  // Logging
  debug?: boolean;
  logger?: Logger;
  
  // Advanced
  sessionAffinity?: boolean;
  sessionAffinityKey?: string;
  batchUpdates?: boolean;
  batchSize?: number;
  batchInterval?: number;
  
  // Performance
  maxConcurrentRequests?: number;
  requestTimeout?: number;
  
  // Error handling
  errorHandler?: (error: Error) => void;
  
  // Lifecycle
  onReady?: () => Promise<void>;
  onConnected?: () => Promise<void>;
  onDisconnected?: () => Promise<void>;
}

/**
 * Validated and resolved configuration
 */
export interface ResolvedEventHubConfig extends EventHubConfig {
  // All optional fields have defaults
  presenceUpdateInterval: number;
  presenceExpiration: number;
  heartbeatInterval: number;
}
```

### Provider Interfaces

```typescript
/**
 * Storage provider interface
 */
export interface StorageProvider {
  get: (key: string) => Promise<string | null>;
  set: (key: string, value: string, ttl?: number) => Promise<void>;
  delete: (key: string) => Promise<void>;
  clear?: () => Promise<void>;
}

/**
 * Authentication provider
 */
export interface AuthProvider {
  validate: (token: string) => Promise<UserInfo>;
  shouldRefresh: (expiresIn: number) => boolean;
  refresh: (token: string) => Promise<string>;
}

/**
 * Logger interface
 */
export interface Logger {
  debug: (message: string, data?: unknown) => void;
  info: (message: string, data?: unknown) => void;
  warn: (message: string, data?: unknown) => void;
  error: (message: string, error?: Error | unknown) => void;
}

/**
 * Metrics collector
 */
export interface MetricsCollector {
  recordPresenceUpdate: (duration: number) => void;
  recordContextSwitch: (duration: number) => void;
  recordMetadataUpdate: (duration: number) => void;
  recordLatency: (latency: number) => void;
  incrementCounter: (name: string, value?: number) => void;
  setGauge: (name: string, value: number) => void;
  getMetrics: () => Record<string, unknown>;
}

/**
 * Context resolver (custom context matching)
 */
export interface ContextResolver {
  resolve: (data: unknown) => Promise<Context> | Context;
}

/**
 * Presence matcher (custom matching logic)
 */
export interface PresenceMatcher {
  match: (user1: Presence, user2: Presence) => Promise<boolean> | boolean;
}
```

### User Types

```typescript
/**
 * User information from auth provider
 */
export interface UserInfo {
  id: UserId;
  displayName: string;
  email?: string;
  role: UserRole;
  permissions?: string[];
  organisation?: string;
  team?: string;
  metadata?: Record<string, unknown>;
}

/**
 * User session
 */
export interface UserSession {
  sessionId: SessionId;
  userId: UserId;
  startedAt: Date;
  lastActivity: Date;
  expiresAt: Date;
  metadata: Record<string, unknown>;
}
```

---

## Event Models

### Event Types

```typescript
/**
 * All events emitted by EventHub
 */
export type EventHubEvent = 
  | ConnectionEvent
  | ContextEvent
  | PresenceEvent
  | MetadataEvent
  | ErrorEvent
  | SystemEvent;

/**
 * Connection events
 */
export interface ConnectionEvent {
  type: 'connected' | 'disconnected' | 'reconnecting' | 'error';
  timestamp: Date;
  data?: unknown;
}

/**
 * Context events
 */
export interface ContextEvent {
  type: 'context:joined' | 'context:left' | 'context:changed';
  contextId: ContextId;
  previousContextId?: ContextId;
  timestamp: Date;
}

/**
 * Metadata events
 */
export interface MetadataEvent {
  type: 'metadata:updated' | 'metadata:sent';
  userId: UserId;
  contextId: ContextId;
  changes: string[];
  timestamp: Date;
}

/**
 * Error events
 */
export interface ErrorEvent {
  type: 'error';
  error: Error;
  timestamp: Date;
  recoverable: boolean;
}

/**
 * System events
 */
export interface SystemEvent {
  type: 'ready' | 'shutdown' | 'health-check';
  timestamp: Date;
}
```

---

## Architecture Patterns

### Context Matching Flow Diagram

```
Input: Current Application State
    ↓
┌─────────────────────────────────────┐
│ Extract Context Parameters          │
│ (URL, component state, runtime data)│
└────────────────┬────────────────────┘
                 ↓
┌─────────────────────────────────────┐
│ Determine Context Type              │
│ (Page, Report, Dashboard, etc.)     │
└────────────────┬────────────────────┘
                 ↓
┌─────────────────────────────────────┐
│ Apply Matching Strategy             │
│ ┌─────────────────────────────────┐ │
│ │ Exact:   All fields must match  │ │
│ │ Partial: Subset of fields match │ │
│ │ Custom:  Custom logic           │ │
│ └─────────────────────────────────┘ │
└────────────────┬────────────────────┘
                 ↓
┌─────────────────────────────────────┐
│ Generate Context Identity           │
│ (Deterministic hash)                │
└────────────────┬────────────────────┘
                 ↓
┌─────────────────────────────────────┐
│ Compare with Previous Context       │
├─────────────────────────────────────┤
│ Same?  ─→ Stay in context           │
│ Different? ─→ Leave old, join new   │
└────────────────┬────────────────────┘
                 ↓
         Updated Context
```

### Metadata Update Flow

```
Application State Changes
    ↓
┌──────────────────────────────────────┐
│ Metadata Providers Poll Application  │
│ at Configured Intervals              │
└────────────────┬─────────────────────┘
                 ↓
┌──────────────────────────────────────┐
│ Detect Changes                       │
│ (Hashing, comparison)                │
└────────────────┬─────────────────────┘
                 ↓
        No Change? → Skip
                 ↓ Changed
┌──────────────────────────────────────┐
│ Apply Debounce/Throttle              │
└────────────────┬─────────────────────┘
                 ↓
┌──────────────────────────────────────┐
│ Batch with Other Updates             │
│ (Optional: combine multiple updates)  │
└────────────────┬─────────────────────┘
                 ↓
┌──────────────────────────────────────┐
│ Send to Server                       │
│ (Include only changed fields)        │
└────────────────┬─────────────────────┘
                 ↓
       Server Broadcasts to
      Other Users in Context
```

### Presence Lifecycle

```
User Navigates to Application
    ↓
┌──────────────────────────────────┐
│ EventHub.connect()               │
│ - Authenticate                   │
│ - Establish WebSocket            │
└────────────┬─────────────────────┘
             ↓
┌──────────────────────────────────┐
│ Initialize Metadata Providers    │
│ - Start polling for changes      │
└────────────┬─────────────────────┘
             ↓
┌──────────────────────────────────┐
│ eventHub.joinContext()           │
│ - Determine context              │
│ - Publish presence               │
└────────────┬─────────────────────┘
             ↓
┌──────────────────────────────────┐
│ Listen for Events                │
│ - Other users joined             │
│ - Other users metadata changed   │
└────────────┬─────────────────────┘
             ↓
      User Active in Context
      ↓         ↓         ↓
    Idle    Editing   Viewing
             ↓
┌──────────────────────────────────┐
│ eventHub.leaveContext() or       │
│ eventHub.updateContext()         │
└────────────┬─────────────────────┘
             ↓
┌──────────────────────────────────┐
│ Broadcast Leave/Context Change   │
│ - Notify other users             │
└────────────┬─────────────────────┘
             ↓
      (Loop or disconnect)
```

### Multi-Context Architecture

```
                  Application
                       ↓
        ┌──────────────┼──────────────┐
        ↓              ↓              ↓
    PageContext  ReportContext  DashboardContext
    (URL-based)  (Report+Params) (Dashboard+Org)
        ↓              ↓              ↓
    ┌───────────────────────────────────────┐
    │         EventHub Context Manager      │
    │                                       │
    │  - Track current context(s)           │
    │  - Manage transitions                 │
    │  - Broadcast changes                  │
    └───────────────────────────────────────┘
        ↓              ↓              ↓
    Presence       Presence       Presence
    for Page       for Report     for Dashboard
        ↓              ↓              ↓
    User List      User List      User List
    Page A          Report X       Dashboard Y
```

---

## Deployment Topologies

### Single Server

```
┌─────────────────────────────────┐
│     Application Clients         │
│  (Browser, Mobile, Desktop)     │
└────────────────┬────────────────┘
                 ↓
        WebSocket Connection
                 ↓
┌─────────────────────────────────┐
│     EventHub Server             │
│  ┌───────────────────────────┐  │
│  │ Context Manager           │  │
│  │ Presence Manager          │  │
│  │ Metadata Aggregator       │  │
│  │ Event Broadcaster         │  │
│  └───────────────────────────┘  │
└────────────────┬────────────────┘
                 ↓
        ┌────────────────────┐
        │ In-Memory Store    │
        └────────────────────┘
```

### Distributed with Redis

```
┌─────────────────────────────────┐
│     Application Clients         │
└────────────┬────────────────────┘
             ↓
    ┌────────┴─────────┐
    ↓                  ↓
┌─────────────┐  ┌─────────────┐
│EventHub-1   │  │EventHub-2   │
│ (Sticky     │  │ (Sticky     │
│  Session)   │  │  Session)   │
└──────┬──────┘  └──────┬──────┘
       │                │
       └────────┬───────┘
                ↓
        ┌──────────────────┐
        │ Redis Pub/Sub    │
        │ (Shared State)   │
        └──────────────────┘
                ↓
        ┌──────────────────┐
        │ External Storage │
        │ (PostgreSQL)     │
        └──────────────────┘
```

### Kubernetes Deployment

```
┌────────────────────────────────────────────────────┐
│  Kubernetes Cluster                               │
│                                                    │
│  ┌──────────────────────────────────────────────┐ │
│  │ Ingress (SSL Termination)                    │ │
│  │ - NGINX                                      │ │
│  │ - Sticky Sessions                           │ │
│  └───────┬──────────────────────────────────────┘ │
│          ↓                                        │
│  ┌──────────────────────────────────────────────┐ │
│  │ Service (Load Balancing)                     │ │
│  └───────┬──────────────────────────────────────┘ │
│          ↓                                        │
│  ┌────────┴──────────┬──────────────┐            │
│  ↓                   ↓              ↓            │
│  Pod-1           Pod-2           Pod-N          │
│  EventHub        EventHub         EventHub       │
│  Instance        Instance         Instance       │
│                                                   │
│  ┌──────────────────────────────────────────────┐ │
│  │ StatefulSet: Redis                          │ │
│  │ - Persistent Storage                        │ │
│  │ - Shared State                              │ │
│  └──────────────────────────────────────────────┘ │
│                                                    │
│  ┌──────────────────────────────────────────────┐ │
│  │ ConfigMap                                    │ │
│  │ - Context Definitions                       │ │
│  │ - Matching Rules                            │ │
│  └──────────────────────────────────────────────┘ │
└────────────────────────────────────────────────────┘
```

### Cloud-Native with Multiple Regions

```
┌─────────────────────────────────────────────────────────┐
│ Global Load Balancer                                    │
│ (GeoDNS, Cloudflare, Route53)                          │
└──────┬─────────────────────────┬──────────────────┬──────┘
       │                         │                  │
       ↓                         ↓                  ↓
┌─────────────┐        ┌──────────────┐    ┌─────────────┐
│Region: US   │        │Region: EU    │    │Region: APAC │
│             │        │              │    │             │
│┌───────────┐│        │┌───────────┐ │    │┌───────────┐│
││EventHub   ││        ││EventHub   │ │    ││EventHub   ││
││Cluster    ││        ││Cluster    │ │    ││Cluster    ││
│└─────┬─────┘│        │└─────┬─────┘ │    │└─────┬─────┘│
│      ↓      │        │      ↓      │    │      ↓      │
│  ┌────────┐ │        │ ┌────────┐  │    │ ┌────────┐  │
│  │Redis   │ │        │ │Redis   │  │    │ │Redis   │  │
│  │Cluster │ │        │ │Cluster │  │    │ │Cluster │  │
│  └────────┘ │        │ └────────┘  │    │ └────────┘  │
└──────┬──────┘        └──────┬──────┘    └──────┬──────┘
       │                      │                   │
       │      Cross-Region Replication            │
       └──────────────┬───────────────────────────┘
                      ↓
            ┌──────────────────┐
            │ Global Cache     │
            │ (CDN-like)       │
            └──────────────────┘
```

---

## Reference Implementations

### React Hook Implementation

```typescript
// hooks/useEventHub.ts
import { useEffect, useState, useCallback } from 'react';
import { EventHub } from '@eventhub/client';

export interface UseEventHubOptions {
  url: string;
  token: () => Promise<string>;
  context: ContextParams;
}

export function useEventHub(options: UseEventHubOptions) {
  const [eventHub] = useState(() => new EventHub({ url: options.url, token: options.token }));
  const [isConnected, setIsConnected] = useState(false);
  const [users, setUsers] = useState<Presence[]>([]);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    let isMounted = true;

    const setup = async () => {
      try {
        await eventHub.connect();
        if (isMounted) setIsConnected(true);

        await eventHub.joinContext(options.context);

        const initialUsers = await eventHub.getUsersInContext();
        if (isMounted) {
          setUsers(initialUsers.filter(u => u.userId !== eventHub.userId));
        }
      } catch (err) {
        if (isMounted) setError(err as Error);
      }
    };

    setup();

    const handleJoined = (user: Presence) => {
      if (isMounted && user.userId !== eventHub.userId) {
        setUsers(prev => [...prev, user]);
      }
    };

    const handleLeft = (user: Presence) => {
      if (isMounted) {
        setUsers(prev => prev.filter(u => u.userId !== user.userId));
      }
    };

    eventHub.on('presence:joined', handleJoined);
    eventHub.on('presence:left', handleLeft);

    return () => {
      isMounted = false;
      eventHub.off('presence:joined', handleJoined);
      eventHub.off('presence:left', handleLeft);
      eventHub.disconnect();
    };
  }, [eventHub, options]);

  return { eventHub, isConnected, users, error };
}
```

### Vue Composition API Implementation

```typescript
// composables/usePresence.ts
import { ref, onMounted, onUnmounted, computed } from 'vue';
import { EventHub } from '@eventhub/client';

export function usePresence(options: UseEventHubOptions) {
  const eventHub = ref<EventHub | null>(null);
  const users = ref<Presence[]>([]);
  const isConnected = ref(false);
  const error = ref<Error | null>(null);

  const userCount = computed(() => users.value.length);
  const activeUsers = computed(() => users.value.filter(u => u.isActive));

  const updateMetadata = async (metadata: Partial<RuntimeMetadata>) => {
    if (eventHub.value) {
      await eventHub.value.updateMetadata(metadata);
    }
  };

  onMounted(async () => {
    try {
      eventHub.value = new EventHub({
        url: options.url,
        token: options.token,
      });

      await eventHub.value.connect();
      isConnected.value = true;

      await eventHub.value.joinContext(options.context);

      const initialUsers = await eventHub.value.getUsersInContext();
      users.value = initialUsers.filter(u => u.userId !== eventHub.value!.userId);

      eventHub.value.on('presence:joined', (user) => {
        if (user.userId !== eventHub.value!.userId) {
          users.value.push(user);
        }
      });

      eventHub.value.on('presence:left', (user) => {
        users.value = users.value.filter(u => u.userId !== user.userId);
      });

      eventHub.value.on('presence:updated', (user) => {
        const index = users.value.findIndex(u => u.userId === user.userId);
        if (index !== -1) {
          users.value[index] = user;
        }
      });
    } catch (err) {
      error.value = err as Error;
    }
  });

  onUnmounted(() => {
    if (eventHub.value) {
      eventHub.value.disconnect();
    }
  });

  return {
    eventHub,
    users,
    isConnected,
    error,
    userCount,
    activeUsers,
    updateMetadata,
  };
}
```

---

## Type Safety Best Practices

### Using Branded Types

```typescript
// ✅ Type-safe
const userId = createUserId('user-123');
const contextId = createContextId('context-456');

function processUser(id: UserId) {
  // Can only pass UserId, not arbitrary strings
}

processUser(userId);  // ✅ OK
processUser('user-123');  // ❌ Type error!

// ✅ Prevents mixing types
function compareIds(userId: UserId, contextId: ContextId) {
  // Even though both are strings at runtime,
  // TypeScript prevents accidental mixing
  return userId === contextId;  // ❌ Type error!
}
```

### Strict Config Validation

```typescript
// Define config with proper types
interface StrictEventHubConfig extends EventHubConfig {
  // All required fields
  url: string;
  token: () => Promise<string> | string;
  contexts: ContextConfig[];  // Required, not optional
}

// ✅ Validate at startup
const validateConfig = (config: EventHubConfig): StrictEventHubConfig => {
  if (!config.url) throw new Error('url is required');
  if (!config.contexts || config.contexts.length === 0) {
    throw new Error('At least one context is required');
  }
  return config as StrictEventHubConfig;
};

const config = validateConfig(userProvidedConfig);
```

### Plugin Type Safety

```typescript
// ✅ Type-safe plugin
class MyPlugin implements EventHubPlugin {
  name = 'MyPlugin';
  version = '1.0.0';

  on(hook: PluginHook | string, handler: PluginHandler) {
    if (hook === PluginHook.AFTER_JOIN_CONTEXT) {
      // handler is now properly typed
      handler(data, context);
    }
  }
}

// ❌ Type mismatch caught
class BadPlugin implements EventHubPlugin {
  name = 'BadPlugin';
  version = '1.0.0';

  on(hook: PluginHook | string, handler: (data: unknown) => unknown) {
    // Error: handler should be PluginHandler type
  }
}
```

---

## Summary

This reference document provides:

1. **Core Types**: UUID, EventEnvelope, Identity types
2. **Context System**: Types for defining, matching, and querying contexts
3. **Presence System**: Complete type definitions for tracking user presence
4. **Metadata System**: Runtime metadata, providers, and updates
5. **Plugin System**: Hook points, interfaces, and plugin lifecycle
6. **Configuration Types**: Complete config structure with validation
7. **Event Models**: All event types emitted by EventHub
8. **Architecture Patterns**: Visual diagrams of key flows
9. **Deployment Topologies**: From single-server to multi-region
10. **Reference Implementations**: React, Vue, and generic patterns

Use these types as the foundation for building EventHub integrations.
