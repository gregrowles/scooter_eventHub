/**
 * Core Event Platform Type Definitions
 *
 * This module defines the fundamental types and interfaces used throughout
 * the event platform. All other packages depend on these definitions.
 *
 * @module @eventplatform/core
 */

/* eslint-disable-next-line @typescript-eslint/no-unused-vars */

/**
 * Represents a UUID v4 identifier as a string.
 * Used for event IDs, correlation IDs, and causation IDs.
 */
export type UUID = string & { readonly __brand: 'UUID' };

/**
 * Creates a branded UUID type for compile-time type safety.
 */
export function brandUUID(id: string): UUID {
  return id as UUID;
}

/**
 * Event envelope structure containing metadata and payload.
 *
 * This is the core abstraction for all events in the platform.
 * Events are immutable once created.
 *
 * @template T - The type of the event payload
 */
export interface EventEnvelope<T = unknown> {
  /**
   * Unique identifier for this event (UUID v4).
   */
  id: UUID;

  /**
   * Event type in namespace notation (e.g., "patient.created", "order.shipped").
   * Supports versioning: "v1.patient.created", "v2.order.updated".
   */
  type: string;

  /**
   * Schema version of the event payload for migration support.
   * Incremented when event structure changes.
   */
  version: number;

  /**
   * ISO 8601 timestamp when the event was created at source.
   * Important for replay and ordering.
   */
  timestamp: Date;

  /**
   * Source/origin of the event (service name, domain).
   * Used for debugging and routing.
   */
  source: string;

  /**
   * Correlation ID for tracing related events across services.
   * All events in a logical transaction share the same correlation ID.
   */
  correlationId: UUID;

  /**
   * Causation ID: the ID of the event that caused this event.
   * Forms the causal chain in event sourcing.
   */
  causationId?: UUID;

  /**
   * Optional tenant ID for multi-tenant systems.
   * Used for data isolation and authorization.
   */
  tenantId?: string;

  /**
   * Schema version for payload structure compatibility.
   * Used by validators and upcasters.
   */
  schemaVersion: number;

  /**
   * The actual event payload/data.
   */
  payload: T;

  /**
   * Extensible metadata. Contains user-defined context.
   */
  metadata: Record<string, unknown>;
}

/**
 * Result of attempting to deliver an event.
 */
export interface DeliveryResult {
  /**
   * Whether the delivery was successful.
   */
  success: boolean;

  /**
   * HTTP status code (for HTTP transports) or transport-specific code.
   */
  statusCode?: number;

  /**
   * Delivery attempt timestamp.
   */
  attemptedAt: Date;

  /**
   * Response body or error message.
   */
  response?: string;

  /**
   * Time taken to deliver (milliseconds).
   */
  duration: number;

  /**
   * Transport-specific error details.
   */
  error?: {
    message: string;
    code?: string;
    retryable: boolean;
  };
}

/**
 * Generic event handler function type.
 *
 * @template T - The event payload type
 */
export type EventHandler<T = unknown> = (event: EventEnvelope<T>) => Promise<void> | void;

/**
 * Configuration for an event subscription.
 */
export interface SubscriptionOptions<_T = unknown> {
  /**
   * Handle events matching this type pattern.
   * Supports wildcards: "patient.*", "*.created", "**"
   */
  pattern?: string;

  /**
   * Maximum number of concurrent handlers.
   */
  concurrency?: number;

  /**
   * Retry policy for this subscription.
   */
  retryPolicy?: RetryPolicy;

  /**
   * Timeout in milliseconds for handler execution.
   */
  timeout?: number;

  /**
   * Custom metadata for this subscription.
   */
  metadata?: Record<string, unknown>;
}

/**
 * Configuration for publishing an event.
 */
export interface PublishOptions {
  /**
   * Override the source field.
   */
  source?: string;

  /**
   * Override the timestamp.
   */
  timestamp?: Date;

  /**
   * Correlation ID for tracing.
   */
  correlationId?: UUID;

  /**
   * Causation ID for event sourcing.
   */
  causationId?: UUID;

  /**
   * Tenant ID for multi-tenancy.
   */
  tenantId?: string;

  /**
   * Additional metadata to include.
   */
  metadata?: Record<string, unknown>;

  /**
   * Custom schema version.
   */
  schemaVersion?: number;

  /**
   * Whether to wait for all handlers (at-least-once) or return immediately (best-effort).
   */
  waitForHandlers?: boolean;
}

/**
 * Routing pattern for wildcard matching.
 */
export interface RoutingPattern {
  /**
   * Pattern string supporting wildcards.
   */
  pattern: string;

  /**
   * Handler for matching events.
   */
  handler: EventHandler;

  /**
   * Priority (higher executes first).
   */
  priority?: number;
}

/**
 * Transport abstraction layer.
 *
 * Every transport (HTTP, Kafka, MQTT, etc.) implements this interface.
 */
export interface EventTransport {
  /**
   * Send an event via this transport.
   *
   * @param event - The event to send
   * @returns Delivery result
   */
  send<T>(event: EventEnvelope<T>): Promise<DeliveryResult>;

  /**
   * Start receiving events via this transport.
   *
   * @param handler - Handler function for received events
   */
  receive(handler: EventHandler): Promise<void>;

  /**
   * Shutdown the transport cleanly.
   */
  shutdown(): Promise<void>;
}

/**
 * Retry policy configuration.
 */
export interface RetryPolicy {
  /**
   * Maximum number of retry attempts.
   */
  maxAttempts: number;

  /**
   * Backoff strategy.
   */
  backoffStrategy: 'exponential' | 'linear' | 'fixed';

  /**
   * Initial delay in milliseconds.
   */
  initialDelayMs: number;

  /**
   * Maximum delay in milliseconds.
   */
  maxDelayMs: number;

  /**
   * Whether to add jitter to backoff.
   */
  jitter?: boolean;

  /**
   * Jitter factor (0.0 to 1.0).
   */
  jitterFactor?: number;
}

/**
 * Plugin hook points in the event lifecycle.
 */
export type EventPluginHook =
  | 'beforePublish'
  | 'afterPublish'
  | 'beforeDeliver'
  | 'afterDeliver'
  | 'onError'
  | 'onRetry'
  | 'onSuccess'
  | 'onDLQ';

/**
 * Plugin context passed to hook handlers.
 */
export interface PluginContext<T = unknown> {
  /**
   * The event being processed.
   */
  event: EventEnvelope<T>;

  /**
   * Hook name that triggered this.
   */
  hook: EventPluginHook;

  /**
   * Delivery result (if applicable).
   */
  deliveryResult?: DeliveryResult;

  /**
   * Error details (if applicable).
   */
  error?: Error;

  /**
   * Metadata for custom use.
   */
  metadata?: Record<string, unknown>;
}

/**
 * Plugin hook handler function.
 */
export type PluginHookHandler<T = unknown> = (
  context: PluginContext<T>
) => Promise<void> | void;

/**
 * Plugin interface.
 *
 * Plugins extend the core platform with custom behavior.
 */
export interface EventPlugin {
  /**
   * Name of the plugin (must be unique).
   */
  name: string;

  /**
   * Plugin version.
   */
  version: string;

  /**
   * Register hook handlers.
   *
   * @param hook - Hook point name
   * @param handler - Handler function
   */
  on<T = unknown>(hook: EventPluginHook, handler: PluginHookHandler<T>): void;

  /**
   * Initialize plugin with context.
   */
  initialize?(): Promise<void>;

  /**
   * Cleanup plugin resources.
   */
  shutdown?(): Promise<void>;
}

/**
 * Signature validation strategy.
 */
export interface SigningStrategy {
  /**
   * Sign an event payload.
   *
   * @param payload - Payload to sign
   * @param secret - Secret key
   * @returns Signature string
   */
  sign(payload: string | Uint8Array, secret: string | Uint8Array): string;

  /**
   * Verify an event signature.
   *
   * @param payload - Payload to verify
   * @param signature - Signature to check
   * @param secret - Secret key
   * @returns Whether signature is valid
   */
  verify(payload: string | Uint8Array, signature: string, secret: string | Uint8Array): boolean;
}

/**
 * Storage adapter for persisting events and delivery history.
 */
export interface EventStore {
  /**
   * Store an event.
   */
  storeEvent<T>(event: EventEnvelope<T>): Promise<void>;

  /**
   * Retrieve an event by ID.
   */
  getEvent<T = unknown>(id: UUID): Promise<EventEnvelope<T> | undefined>;

  /**
   * Query events matching criteria.
   */
  queryEvents(filter: QueryFilter): Promise<EventEnvelope[]>;

  /**
   * Delete an event (for compliance/cleanup).
   */
  deleteEvent(id: UUID): Promise<void>;
}

/**
 * Query filter for event storage.
 */
export interface QueryFilter {
  /**
   * Match events of this type.
   */
  type?: string;

  /**
   * Match events from this source.
   */
  source?: string;

  /**
   * Match events with this tenant ID.
   */
  tenantId?: string;

  /**
   * Match events with this correlation ID.
   */
  correlationId?: UUID;

  /**
   * Match events after this timestamp.
   */
  since?: Date;

  /**
   * Match events before this timestamp.
   */
  until?: Date;

  /**
   * Maximum number of results.
   */
  limit?: number;

  /**
   * Skip first N results.
   */
  offset?: number;
}

/**
 * Delivery log entry for tracking delivery attempts.
 */
export interface DeliveryLogEntry {
  /**
   * Unique ID for this delivery attempt.
   */
  id: UUID;

  /**
   * The event that was delivered.
   */
  eventId: UUID;

  /**
   * Subscriber/endpoint that received the event.
   */
  subscriberId: string;

  /**
   * Delivery result.
   */
  result: DeliveryResult;

  /**
   * Retry attempt number.
   */
  attemptNumber: number;

  /**
   * Whether this was the final attempt.
   */
  isFinal: boolean;

  /**
   * When the next retry is scheduled (if not final).
   */
  nextRetryAt?: Date;
}

/**
 * Dead letter entry for events that permanently failed.
 */
export interface DeadLetter {
  /**
   * Unique ID for this DLQ entry.
   */
  id: UUID;

  /**
   * The original event.
   */
  event: EventEnvelope;

  /**
   * Why it was dead-lettered.
   */
  reason: string;

  /**
   * When it was dead-lettered.
   */
  timestamp: Date;

  /**
   * Delivery attempts made before DLQ.
   */
  deliveryAttempts: number;

  /**
   * Last error.
   */
  lastError?: Error;

  /**
   * Custom metadata.
   */
  metadata?: Record<string, unknown>;
}

/**
 * Central event platform interface.
 *
 * This is the main API users interact with.
 */
export interface EventPlatform {
  /**
   * Publish an event.
   *
   * @param type - Event type
   * @param payload - Event payload
   * @param options - Publication options
   */
  publish<T>(type: string, payload: T, options?: PublishOptions): Promise<UUID>;

  /**
   * Subscribe to events matching a pattern.
   *
   * @param pattern - Event type pattern
   * @param handler - Handler function
   * @param options - Subscription options
   * @returns Unsubscribe function
   */
  subscribe<T = unknown>(
    pattern: string,
    handler: EventHandler<T>,
    options?: SubscriptionOptions<T>
  ): Promise<() => Promise<void>>;

  /**
   * Register a plugin.
   *
   * @param plugin - Plugin instance
   */
  use(plugin: EventPlugin): void;

  /**
   * Start the event platform.
   */
  start(): Promise<void>;

  /**
   * Gracefully shutdown the platform.
   */
  shutdown(): Promise<void>;

  /**
   * Get delivery history for an event.
   *
   * @param eventId - Event ID
   */
  getDeliveryHistory(eventId: UUID): Promise<DeliveryLogEntry[]>;

  /**
   * Access the dead letter queue.
   */
  deadLetterQueue(): Promise<DeadLetter[]>;

  /**
   * Replay events from storage.
   *
   * @param filter - Filter for events to replay
   */
  replay(filter: QueryFilter): Promise<number>;
}

/**
 * Event platform configuration.
 */
export interface EventPlatformConfig {
  /**
   * Transport to use for event delivery.
   */
  transport: EventTransport;

  /**
   * Signing strategy for webhook signatures.
   */
  signing?: SigningStrategy;

  /**
   * Event storage adapter.
   */
  storage?: EventStore;

  /**
   * Default retry policy.
   */
  retries?: RetryPolicy;

  /**
   * Source identifier for this platform instance.
   */
  source?: string;

  /**
   * Whether to store all events.
   */
  storeAllEvents?: boolean;

  /**
   * Whether to store delivery logs.
   */
  storeDeliveryLogs?: boolean;
}

/**
 * Utility type for extracting payload type from an event envelope.
 *
 * @example
 * type UserCreatedPayload = Payload<typeof userCreatedEvent>;
 */
export type Payload<T extends EventEnvelope> = T extends EventEnvelope<infer P> ? P : never;

/**
 * Utility type for ensuring strict typing of event handlers.
 *
 * @example
 * const handler: StrictEventHandler<UserCreated> = async (event) => {
 *   // event is strongly typed
 * };
 */
export type StrictEventHandler<T> = EventHandler<T>;
