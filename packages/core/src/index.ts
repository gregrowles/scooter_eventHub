/**
 * @eventplatform/core
 *
 * Core interfaces, types, and business logic for the Event Platform SDK.
 *
 * This package contains:
 * - Event envelope type definitions
 * - Abstract interface definitions
 * - Core orchestrator (EventPlatform)
 * - Event dispatcher and router
 * - Plugin system
 * - Retry engine
 *
 * It has ZERO dependencies on:
 * - HTTP, Kafka, MQTT, or any transport
 * - Databases or storage systems
 * - Logging libraries
 * - Cloud providers
 * - Framework libraries (Express, React, etc.)
 *
 * @example
 * ```typescript
 * import type { EventEnvelope, EventPlatform } from '@eventplatform/core';
 * import { createEventPlatform } from '@eventplatform/core';
 * import { httpTransport } from '@eventplatform/transport-http';
 *
 * const events = createEventPlatform({
 *   transport: httpTransport({ webhookSecret: 'secret' }),
 * });
 *
 * // Publish an event
 * const eventId = await events.publish('user.created', {
 *   userId: '123',
 *   email: 'user@example.com',
 * });
 *
 * // Subscribe to events
 * await events.subscribe('user.*', async (event) => {
 *   console.log(`User event: ${event.type}`, event.payload);
 * });
 * ```
 *
 * @module @eventplatform/core
 */

export * from './types.js';
