/**
 * EventHub SDK - Core Type Definitions
 *
 * Minimized and optimized types for the EventHub global public good SDK.
 * This module contains all fundamental types needed for event delivery.
 *
 * @module eventhub-sdk
 */

/**
 * UUID v4 identifier with branded type for compile-time safety.
 */
export type UUID = string & { readonly __brand: 'UUID' };

/**
 * Create a branded UUID for type safety.
 */
export function brandUUID(id: string): UUID {
  return id as UUID;
}

/**
 * Core event envelope - the universal event format.
 * Works the same across HTTP, Kafka, MQTT, and all transports.
 */
export interface EventEnvelope<T = unknown> {
  /** Unique event ID (UUID v4) */
  id: UUID;

  /** Event type in namespace notation: "user.created", "order.shipped" */
  type: string;

  /** Schema version for event evolution */
  version: number;

  /** ISO 8601 timestamp when event occurred */
  timestamp: Date;

  /** Origin service/domain that published the event */
  source: string;

  /** Correlation ID for distributed tracing */
  correlationId: UUID;

  /** Optional: ID of event that caused this one */
  causationId?: UUID;

  /** Optional: Multi-tenant isolation */
  tenantId?: string;

  /** Payload schema version for upcasting */
  schemaVersion: number;

  /** The actual event payload */
  payload: T;

  /** Custom metadata context */
  metadata: Record<string, unknown>;
}

/**
 * Result of a delivery attempt.
 */
export interface DeliveryResult {
  /** Whether delivery succeeded */
  success: boolean;

  /** HTTP status or transport-specific code */
  statusCode?: number;

  /** When delivery was attempted */
  attemptedAt: Date;

  /** Response body or error message */
  response?: string;

  /** Duration in milliseconds */
  duration: number;

  /** Error details if failed */
  error?: {
    message: string;
    code?: string;
    retryable: boolean;
  };
}

/**
 * Generic event handler function.
 */
export type EventHandler<T = unknown> = (event: EventEnvelope<T>) => Promise<void> | void;

/**
 * Function to unsubscribe from events.
 */
export type Unsubscribe = () => Promise<void>;

/**
 * Transport interface - all transports implement this.
 */
export interface EventTransport {
  /**
   * Send an event through this transport.
   */
  send<T>(event: EventEnvelope<T>): Promise<DeliveryResult>;

  /**
   * Receive events from this transport (for message brokers).
   */
  receive(handler: EventHandler): Promise<void>;

  /**
   * Shutdown and cleanup.
   */
  shutdown(): Promise<void>;
}

/**
 * Options when publishing an event.
 */
export interface PublishOptions {
  /** Delivery guarantee level */
  guarantee?: 'at-least-once' | 'at-most-once' | 'best-effort';

  /** Multi-tenant isolation */
  tenantId?: string;

  /** Custom metadata */
  metadata?: Record<string, unknown>;

  /** Maximum attempts to deliver */
  maxAttempts?: number;

  /** Timeout in milliseconds */
  timeoutMs?: number;
}

/**
 * Options when subscribing to events.
 */
export interface SubscriptionOptions<_T = unknown> {
  /** Multi-tenant isolation */
  tenantId?: string;

  /** Queue name for competing consumers */
  queueName?: string;

  /** Dead letter queue on max retries */
  dlqEnabled?: boolean;
}

/**
 * Plugin hook names.
 */
export type PluginHook =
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
  event: EventEnvelope<T>;
  timestamp: Date;
  error?: Error;
  attempt?: number;
  result?: DeliveryResult;
}

/**
 * Plugin hook handler.
 */
export type PluginHandler<T = unknown> = (context: PluginContext<T>) => Promise<void> | void;

/**
 * Plugin interface.
 */
export interface EventPlugin {
  /** Plugin name */
  name: string;

  /** Plugin version */
  version: string;

  /** Optional: Initialize plugin */
  initialize?(): Promise<void>;

  /** Optional: Cleanup plugin */
  shutdown?(): Promise<void>;

  /** Register hook handler */
  on(hook: PluginHook, handler: PluginHandler): void;
}

/**
 * Main EventHub API.
 */
export interface EventHub {
  /**
   * Publish an event.
   */
  publish<T>(
    type: string,
    payload: T,
    options?: PublishOptions
  ): Promise<UUID>;

  /**
   * Subscribe to events matching a pattern.
   */
  subscribe<T>(
    pattern: string,
    handler: EventHandler<T>,
    options?: SubscriptionOptions<T>
  ): Promise<Unsubscribe>;

  /**
   * Register a plugin.
   */
  use(plugin: EventPlugin): void;

  /**
   * Start the hub.
   */
  start(): Promise<void>;

  /**
   * Shutdown the hub.
   */
  shutdown(): Promise<void>;

  /**
   * Get delivery history for an event.
   */
  getDeliveryHistory(eventId: UUID): Promise<DeliveryLogEntry[]>;

  /**
   * Get dead letter queue.
   */
  getDeadLetterQueue(): Promise<DeadLetter[]>;

  /**
   * Replay events matching filter.
   */
  replay(filter: QueryFilter): Promise<number>;

  /**
   * Get published events (for testing).
   */
  getPublishedEvents?(): Promise<EventEnvelope[]>;

  /**
   * Built-in plugins.
   */
  plugins: {
    logging(options?: LoggingOptions): EventPlugin;
    metrics(options?: MetricsOptions): EventPlugin;
    retry(options?: RetryOptions): EventPlugin;
    signature(options?: SignatureOptions): EventPlugin;
    rateLimit(options?: RateLimitOptions): EventPlugin;
  };
}

/**
 * Delivery log entry.
 */
export interface DeliveryLogEntry {
  eventId: UUID;
  deliveredAt: Date;
  result: DeliveryResult;
}

/**
 * Dead letter entry.
 */
export interface DeadLetter {
  eventId: UUID;
  event: EventEnvelope;
  reason: string;
  failedAt: Date;
}

/**
 * Event query filter.
 */
export interface QueryFilter {
  type?: string | string[];
  source?: string;
  tenantId?: string;
  since?: Date;
  until?: Date;
  limit?: number;
}

/**
 * Logging plugin options.
 */
export interface LoggingOptions {
  level?: 'debug' | 'info' | 'warn' | 'error';
  format?: 'json' | 'text';
  includePayload?: boolean;
}

/**
 * Metrics plugin options.
 */
export interface MetricsOptions {
  endpoint?: string;
  interval?: number;
  includeHistogram?: boolean;
}

/**
 * Retry plugin options.
 */
export interface RetryOptions {
  maxAttempts?: number;
  backoffMs?: number;
  maxBackoffMs?: number;
  jitterFactor?: number;
}

/**
 * Signature plugin options.
 */
export interface SignatureOptions {
  algorithm?: 'sha256' | 'sha512';
  headerName?: string;
  includeTimestamp?: boolean;
}

/**
 * Rate limit plugin options.
 */
export interface RateLimitOptions {
  perSecond?: number;
  perMinute?: number;
  perHour?: number;
  perTenant?: boolean;
}

/**
 * Transport configuration.
 */
export interface TransportConfig {
  type: string;
}

/**
 * HTTP transport configuration.
 */
export interface HttpTransportConfig extends TransportConfig {
  type: 'http';
  endpoints: string[];
  secret?: string;
  retry?: RetryOptions;
  timeout?: number;
  headers?: Record<string, string>;
}

/**
 * Kafka transport configuration.
 */
export interface KafkaTransportConfig extends TransportConfig {
  type: 'kafka';
  brokers: string[];
  topics?: Record<string, string>;
  groupId?: string;
}

/**
 * MQTT transport configuration.
 */
export interface MqttTransportConfig extends TransportConfig {
  type: 'mqtt';
  brokers: string[];
  topicPrefix?: string;
  qos?: 0 | 1 | 2;
}

/**
 * Memory transport configuration (for testing).
 */
export interface MemoryTransportConfig extends TransportConfig {
  type: 'memory';
}

/**
 * EventHub configuration.
 */
export interface EventHubConfig {
  transport: EventTransport | TransportConfig;
  store?: EventStore;
  logger?: Logger;
  signer?: SigningStrategy;
}

/**
 * Event storage interface.
 */
export interface EventStore {
  store<T>(event: EventEnvelope<T>): Promise<void>;
  retrieve(id: UUID): Promise<EventEnvelope | null>;
  query(filter: QueryFilter): Promise<EventEnvelope[]>;
  shutdown(): Promise<void>;
}

/**
 * Logger interface.
 */
export interface Logger {
  debug(message: string, context?: Record<string, unknown>): void;
  info(message: string, context?: Record<string, unknown>): void;
  warn(message: string, context?: Record<string, unknown>): void;
  error(message: string, error?: Error | string): void;
}

/**
 * Signing strategy interface.
 */
export interface SigningStrategy {
  sign(data: string): Promise<string>;
  verify(data: string, signature: string): Promise<boolean>;
}

/**
 * Event router interface.
 */
export interface EventRouter {
  subscribe(pattern: string, handler: EventHandler): Promise<Unsubscribe>;
  dispatch<T>(event: EventEnvelope<T>): Promise<void>;
}

/**
 * Delivery attempt tracking.
 */
export interface DeliveryAttempt {
  eventId: UUID;
  attempt: number;
  result: DeliveryResult;
  nextRetryAt?: Date;
}

/**
 * Plugin manager interface.
 */
export interface PluginManager {
  register(plugin: EventPlugin): Promise<void>;
  callHook(hook: PluginHook, context: PluginContext): Promise<void>;
  shutdown(): Promise<void>;
}

/**
 * Create EventHub instance.
 */
export function createHub(config: EventHubConfig): EventHub {
  // Implementation will be in hub.ts
  throw new Error('Not implemented');
}

/**
 * HTTP Transport factory.
 */
export function httpTransport(config: Partial<HttpTransportConfig>): EventTransport {
  // Implementation will be in transports/http.ts
  throw new Error('Not implemented');
}

/**
 * Kafka Transport factory.
 */
export function kafkaTransport(config: Partial<KafkaTransportConfig>): EventTransport {
  // Implementation will be in transports/kafka.ts
  throw new Error('Not implemented');
}

/**
 * MQTT Transport factory.
 */
export function mqttTransport(config: Partial<MqttTransportConfig>): EventTransport {
  // Implementation will be in transports/mqtt.ts
  throw new Error('Not implemented');
}

/**
 * Memory Transport factory (for testing).
 */
export function memoryTransport(config?: Partial<MemoryTransportConfig>): EventTransport {
  // Implementation will be in transports/memory.ts
  throw new Error('Not implemented');
}
