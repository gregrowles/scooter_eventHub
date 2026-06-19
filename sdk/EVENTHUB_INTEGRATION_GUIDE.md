# EventHub Developer Integration Guide

**Production-Ready Real-Time Presence & Collaboration Platform**

> Complete guide for configuring, deploying, and integrating EventHub into enterprise applications.

---

## Table of Contents

1. [Overview](#overview)
2. [Core Concepts](#core-concepts)
3. [Installation & Setup](#installation--setup)
4. [Configuration Architecture](#configuration-architecture)
5. [Context Engine](#context-engine)
6. [Presence API](#presence-api)
7. [Runtime Metadata](#runtime-metadata)
8. [Presence Matching](#presence-matching)
9. [Integration Examples](#integration-examples)
10. [Security](#security)
11. [Performance & Scaling](#performance--scaling)
12. [Deployment](#deployment)
13. [Extensibility](#extensibility)
14. [Best Practices](#best-practices)
15. [Troubleshooting](#troubleshooting)

---

## Overview

EventHub is a real-time presence and collaboration platform that enables applications to:

- **Track user presence** across multiple contexts (pages, reports, dashboards, records)
- **Detect location awareness** ("Who else is here?")
- **Enable collaboration** through shared contexts and activity streams
- **Manage permissions** (read-only, editing, viewing)
- **Publish metadata** (activity, selections, viewport, language)
- **Scale to thousands** of concurrent users
- **Support custom contexts** defined by applications

### Philosophy

**EventHub doesn't assume what "the same place" means.**

Your application decides:
- What constitutes a context
- How contexts are matched
- What presence metadata matters
- Who can see whom

### Architecture Principle: Pluggable Matching

```
Application
    ↓
Define Context(s)
    ↓
Configure Matching Strategy
    ↓
EventHub Engine
    ├─ Exact Match
    ├─ Partial Match
    ├─ Custom Function
    └─ Weighted Match
    ↓
Presence State
    ↓
Broadcast to Users
```

---

## Core Concepts

### Presence

**Definition**: The awareness of who is currently active in a specific context.

```typescript
interface Presence {
  userId: string;
  context: ContextIdentity;
  metadata: RuntimeMetadata;
  joinedAt: Date;
  lastActivity: Date;
  isActive: boolean;
}
```

### Context

**Definition**: A logical location or state in your application where users can be present.

Examples:
- Page: `/dhis-web-myapp/index.html?orgUnit=OU123&period=202401`
- Report: `{ report: "abc123", country: "Kenya", year: 2024 }`
- Dashboard: `{ dashboardId: "dash1", userId: "user1" }`
- Record: `{ recordType: "patient", recordId: "pat123" }`

```typescript
interface Context {
  type: string;           // "PageContext", "ReportContext", etc.
  identity: string;       // Unique identifier for this context
  namespace: string;      // Application-specific namespace
  metadata?: Record<string, unknown>;
}
```

### Context Matching

**Definition**: The algorithm that determines if two users are in "the same place."

Strategies:
- **Exact Match**: All fields must match exactly
- **Partial Match**: Only specified fields must match
- **Wildcard Match**: Support glob patterns
- **Custom Function**: Application-defined logic

### Runtime Metadata

**Definition**: Information published by a user within a context.

Examples:
- `userId`: Identifier
- `displayName`: "John Doe"
- `role`: "Editor", "Viewer"
- `activity`: "editing", "viewing", "idle"
- `selection`: Currently selected item
- `viewport`: Screen coordinates
- `language`: "en", "fr", "sw"

```typescript
interface RuntimeMetadata {
  userId: string;
  displayName: string;
  role: "editor" | "viewer" | "admin";
  activity: "editing" | "viewing" | "idle" | "typing";
  selection?: string;
  viewport?: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  language?: string;
  timezone?: string;
  isReadOnly?: boolean;
  isTyping?: boolean;
  customData?: Record<string, unknown>;
}
```

### Context Types

Applications can define custom context types:

```typescript
type ContextType = 
  | "PageContext"
  | "ReportContext"
  | "DashboardContext"
  | "RecordContext"
  | "DatasetContext"
  | "OrganisationUnitContext"
  | "MapContext"
  | "ChartContext"
  | "CollaborationContext"
  | "CustomContext";
```

---

## Installation & Setup

### Prerequisites

- Node.js 18+
- TypeScript 5.0+ (recommended)
- WebSocket support in runtime
- Redis (for distributed deployments)

### Installation

```bash
npm install @eventhub/core @eventhub/client
# or
yarn add @eventhub/core @eventhub/client
# or
pnpm add @eventhub/core @eventhub/client
```

### Basic Initialization

```typescript
import { EventHub } from '@eventhub/client';

// Create EventHub instance
const eventHub = new EventHub({
  // WebSocket connection
  url: 'wss://eventhub.example.com/ws',
  
  // Authentication
  token: () => getAuthToken(),
  
  // Connection options
  reconnect: true,
  reconnectDelay: 1000,
  reconnectAttempts: 10,
});

// Connect
await eventHub.connect();

// Join context
await eventHub.joinContext({
  type: 'PageContext',
  identity: '/dashboard?orgUnit=OU123',
});

// Listen for presence changes
eventHub.on('presence:joined', (user) => {
  console.log(`${user.displayName} joined`);
});

eventHub.on('presence:left', (user) => {
  console.log(`${user.displayName} left`);
});

// Cleanup
eventHub.disconnect();
```

---

## Configuration Architecture

### Configuration Model

```typescript
interface EventHubConfig {
  // Connection
  url: string;
  token: () => Promise<string> | string;
  reconnect?: boolean;
  reconnectDelay?: number;
  reconnectAttempts?: number;
  
  // Presence
  presenceUpdateInterval?: number;    // ms between presence updates
  presenceExpiration?: number;         // ms before marking inactive
  heartbeatInterval?: number;          // ms between heartbeats
  
  // Contexts
  contexts: ContextConfig[];
  defaultContext?: string;
  
  // Metadata
  metadata?: RuntimeMetadata;
  metadataProviders?: MetadataProvider[];
  
  // Storage
  storage?: StorageProvider;
  
  // Authentication
  auth?: AuthProvider;
  
  // Extensions
  plugins?: EventHubPlugin[];
  
  // Logging
  debug?: boolean;
  logger?: Logger;
}
```

### Context Configuration

```typescript
interface ContextConfig {
  name: string;                        // "PageContext", "ReportContext"
  type: string;                        // Context type identifier
  matching: ContextMatchingConfig;     // How to match contexts
  expiration?: number;                 // ms before context expires
  maxUsers?: number;                   // Max concurrent users
  visibility?: ContextVisibility;      // Who can see this context
}

interface ContextMatchingConfig {
  strategy: "exact" | "partial" | "wildcard" | "custom";
  fields?: string[];                   // For partial matching
  pattern?: string;                    // For wildcard matching
  matcher?: (current: any, previous: any) => boolean;  // Custom
  sensitivity?: "strict" | "relaxed";  // Case sensitivity, trimming
}

type ContextVisibility = "public" | "private" | "authenticated";
```

### Configuration Example: Minimal Setup

```typescript
const config: EventHubConfig = {
  url: 'wss://api.example.com/eventhub',
  token: () => localStorage.getItem('authToken'),
  
  contexts: [
    {
      name: 'PageContext',
      type: 'page',
      matching: {
        strategy: 'exact',  // Full URL must match
      },
      expiration: 300000,   // 5 minutes
    },
  ],
  
  metadata: {
    userId: getCurrentUserId(),
    displayName: getCurrentUserName(),
    role: getCurrentUserRole(),
    language: navigator.language,
  },
};

const eventHub = new EventHub(config);
```

### Configuration Example: Advanced Setup

```typescript
const config: EventHubConfig = {
  url: 'wss://api.example.com/eventhub',
  token: async () => {
    const response = await fetch('/api/auth/token');
    const { token } = await response.json();
    return token;
  },
  
  reconnect: true,
  reconnectDelay: 2000,
  reconnectAttempts: 15,
  
  presenceUpdateInterval: 5000,    // Update presence every 5 seconds
  presenceExpiration: 30000,        // Mark inactive after 30 seconds
  heartbeatInterval: 10000,         // Send heartbeat every 10 seconds
  
  contexts: [
    {
      name: 'ReportContext',
      type: 'report',
      matching: {
        strategy: 'partial',
        fields: ['reportId', 'country', 'year'],  // Match on these
        sensitivity: 'relaxed',
      },
      expiration: 600000,            // 10 minutes
      maxUsers: 100,
      visibility: 'authenticated',
    },
    {
      name: 'DashboardContext',
      type: 'dashboard',
      matching: {
        strategy: 'custom',
        matcher: (current, previous) => {
          // Custom matching logic
          return current.dashboardId === previous.dashboardId &&
                 current.userId === previous.userId;
        },
      },
    },
  ],
  
  metadata: {
    userId: getCurrentUserId(),
    displayName: getCurrentUserName(),
    role: getCurrentUserRole(),
  },
  
  metadataProviders: [
    {
      key: 'activity',
      get: () => getActivityStatus(),
      updateInterval: 1000,
    },
    {
      key: 'viewport',
      get: () => ({
        x: window.scrollX,
        y: window.scrollY,
        width: window.innerWidth,
        height: window.innerHeight,
      }),
      updateInterval: 500,
    },
  ],
  
  debug: process.env.NODE_ENV === 'development',
};

const eventHub = new EventHub(config);
```

### Configuration Validation

EventHub validates configuration at startup:

```typescript
// ✅ Valid configuration
const eventHub = new EventHub({
  url: 'wss://api.example.com/eventhub',
  contexts: [{
    name: 'PageContext',
    type: 'page',
    matching: { strategy: 'exact' },
  }],
});

// ❌ Invalid: Missing required field
const eventHub = new EventHub({
  // Error: url is required
});

// ❌ Invalid: Unknown matching strategy
const eventHub = new EventHub({
  url: 'wss://api.example.com/eventhub',
  contexts: [{
    name: 'PageContext',
    type: 'page',
    matching: { strategy: 'unknown' },  // Error!
  }],
});
```

---

## Context Engine

### How Contexts Work

**Conceptual Flow:**

```
1. User navigates to new location
   ↓
2. Application detects change
   ↓
3. App calls eventHub.updateContext()
   ↓
4. EventHub calculates context identity
   ↓
5. Context identity matches against existing contexts
   ↓
6. If new → leave old, join new
   ↓
7. Broadcast presence to new context
   ↓
8. Notify user of others present
```

### Context Identity

**Definition**: A unique string that identifies a specific context.

EventHub generates context identity using:
1. Context type
2. Matching strategy
3. Context data

Example:

```typescript
// PageContext with exact matching
// URL: /dhis-web-myapp?orgUnit=OU123&period=202401&dataset=abc123
// Identity: "page://dhis-web-myapp?dataset=abc123&orgUnit=OU123&period=202401"

// ReportContext with partial matching
// Data: { reportId: "abc123", country: "Kenya", year: 2024, version: 2 }
// Matching fields: ["reportId", "country", "year"]
// Identity: "report://abc123:Kenya:2024"

// Custom context
// Data: { type: "custom", userId: "user123", recordId: "pat456" }
// Custom matcher returns same identity for same user+record
// Identity: "custom://user123:pat456"
```

### Registering Context Types

Applications register context types before use:

```typescript
eventHub.registerContext({
  name: 'ReportContext',
  type: 'report',
  matching: {
    strategy: 'partial',
    fields: ['reportId', 'country', 'year'],
  },
});

eventHub.registerContext({
  name: 'DashboardContext',
  type: 'dashboard',
  matching: {
    strategy: 'custom',
    matcher: (current, previous) => {
      return current.dashboardId === previous.dashboardId;
    },
  },
});
```

### Context Lifecycle

**State Diagram:**

```
┌──────────────┐
│   Inactive   │◄─────────────────────┐
└──────┬───────┘                       │
       │ updateContext()               │
       ▼                               │
┌──────────────┐                       │
│   Joining    │                       │
└──────┬───────┘                       │
       │ (identity calculated)         │
       ▼                               │
┌──────────────┐                       │
│   Joined     │─── leaveContext() ────┤
└──────┬───────┘                       │
       │ (context changed)             │
       └───────────────────────────────┘
```

### Context Operations

```typescript
// Join a context
await eventHub.joinContext({
  type: 'PageContext',
  identity: '/dashboard?orgUnit=OU123',
});

// Update context (leave old, join new)
await eventHub.updateContext({
  type: 'ReportContext',
  data: {
    reportId: 'abc123',
    country: 'Kenya',
    year: 2024,
  },
});

// Get current context
const currentContext = eventHub.getCurrentContext();
// => { type: "ReportContext", identity: "report://abc123:Kenya:2024" }

// Leave context
await eventHub.leaveContext();

// Get users in current context
const users = await eventHub.getUsersInContext();
// => [{ userId: "user1", displayName: "John", ... }, ...]

// Watch for context changes
eventHub.on('context:changed', (oldContext, newContext) => {
  console.log(`Moved from ${oldContext.type} to ${newContext.type}`);
});
```

---

## Presence API

### Core API

```typescript
// ═══════════════════════════════════════════════════════════
// Connection Management
// ═══════════════════════════════════════════════════════════

// Initialize and connect
const eventHub = new EventHub(config);
await eventHub.connect();

// Check connection status
const isConnected = eventHub.isConnected();
// => true

// Disconnect
await eventHub.disconnect();


// ═══════════════════════════════════════════════════════════
// Context Management
// ═══════════════════════════════════════════════════════════

// Join a context
await eventHub.joinContext({
  type: 'PageContext',
  identity: '/dashboard',
});

// Update current context
await eventHub.updateContext({
  type: 'ReportContext',
  data: { reportId: 'abc123', country: 'Kenya' },
});

// Leave current context
await eventHub.leaveContext();

// Get current context
const context = eventHub.getCurrentContext();

// Get context history
const history = eventHub.getContextHistory();


// ═══════════════════════════════════════════════════════════
// Presence Queries
// ═══════════════════════════════════════════════════════════

// Get users in current context
const users = await eventHub.getUsersInContext();
// => Presence[]

// Get user by ID
const user = await eventHub.getUser('user123');
// => Presence | null

// Get users in specific context
const users = await eventHub.getUsersInContextByIdentity('report://abc123:Kenya:2024');
// => Presence[]

// Get all connected users (across all contexts)
const allUsers = await eventHub.getAllUsers();
// => Presence[]

// Check if user is present
const isPresent = await eventHub.isUserPresent('user123');
// => boolean


// ═══════════════════════════════════════════════════════════
// Metadata Management
// ═══════════════════════════════════════════════════════════

// Update metadata
await eventHub.updateMetadata({
  displayName: 'John Doe',
  activity: 'editing',
  selection: 'row123',
  role: 'editor',
});

// Get metadata for user
const metadata = await eventHub.getMetadata('user123');

// Update single metadata field
await eventHub.updateMetadataField('activity', 'idle');


// ═══════════════════════════════════════════════════════════
// Event Listeners
// ═══════════════════════════════════════════════════════════

// User joined context
eventHub.on('presence:joined', (user: Presence) => {
  console.log(`${user.metadata.displayName} joined`);
});

// User left context
eventHub.on('presence:left', (user: Presence) => {
  console.log(`${user.metadata.displayName} left`);
});

// User metadata changed
eventHub.on('presence:updated', (user: Presence) => {
  console.log(`${user.metadata.displayName} is now ${user.metadata.activity}`);
});

// User became active
eventHub.on('presence:active', (user: Presence) => {
  console.log(`${user.metadata.displayName} is active`);
});

// User became inactive
eventHub.on('presence:inactive', (user: Presence) => {
  console.log(`${user.metadata.displayName} is inactive`);
});

// Context changed
eventHub.on('context:changed', (oldContext, newContext) => {
  console.log(`Moved from ${oldContext.type} to ${newContext.type}`);
});

// Presence list updated
eventHub.on('presence:list', (users: Presence[]) => {
  console.log(`${users.length} users in context`);
});

// Connection events
eventHub.on('connected', () => console.log('Connected'));
eventHub.on('disconnected', () => console.log('Disconnected'));
eventHub.on('error', (error) => console.error('Error:', error));


// ═══════════════════════════════════════════════════════════
// Filtering and Monitoring
// ═══════════════════════════════════════════════════════════

// Watch for specific user activity
eventHub.watchUser('user123', {
  onJoined: (user) => console.log('User joined'),
  onLeft: (user) => console.log('User left'),
  onMetadataChanged: (metadata) => console.log('Metadata changed'),
});

// Get presence statistics
const stats = await eventHub.getPresenceStats();
// => { totalUsers: 42, activeUsers: 38, inactiveUsers: 4 }

// Watch context for changes
eventHub.watchContext({
  onUserJoined: (user) => console.log('User joined context'),
  onUserLeft: (user) => console.log('User left context'),
  onPresenceUpdated: (users) => console.log('Presence updated'),
});
```

---

## Runtime Metadata

### Metadata Structure

```typescript
interface RuntimeMetadata {
  // Identity
  userId: string;
  displayName: string;
  
  // Role and permissions
  role: 'editor' | 'viewer' | 'admin' | 'guest';
  isReadOnly: boolean;
  
  // Activity state
  activity: 'editing' | 'viewing' | 'idle' | 'typing' | 'custom';
  isActive: boolean;
  lastActivity: Date;
  
  // Selection and interaction
  selection?: string;
  isTyping?: boolean;
  
  // Viewport (optional)
  viewport?: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  
  // Localization
  language?: string;
  timezone?: string;
  
  // Organization
  organisation?: string;
  
  // Custom data
  customData?: Record<string, unknown>;
}
```

### Metadata Providers

Metadata providers automatically update metadata at specified intervals:

```typescript
interface MetadataProvider {
  key: string;
  get: () => Promise<unknown> | unknown;
  updateInterval?: number;  // ms between updates
  debounce?: number;        // ms to debounce updates
  shouldUpdate?: (previous: unknown, current: unknown) => boolean;
}
```

### Configuring Metadata

```typescript
const config: EventHubConfig = {
  url: 'wss://api.example.com/eventhub',
  
  // Static metadata
  metadata: {
    userId: getCurrentUserId(),
    displayName: getCurrentUserName(),
    role: getCurrentUserRole(),
    language: navigator.language,
  },
  
  // Dynamic metadata providers
  metadataProviders: [
    {
      key: 'activity',
      get: () => {
        if (document.hidden) return 'idle';
        if (isUserTyping()) return 'typing';
        return 'viewing';
      },
      updateInterval: 1000,
      debounce: 500,
    },
    
    {
      key: 'selection',
      get: () => {
        const selected = document.getSelection();
        return selected ? selected.toString() : undefined;
      },
      updateInterval: 500,
      shouldUpdate: (prev, current) => prev !== current,
    },
    
    {
      key: 'viewport',
      get: () => ({
        x: window.scrollX,
        y: window.scrollY,
        width: window.innerWidth,
        height: window.innerHeight,
      }),
      updateInterval: 200,
    },
  ],
};
```

### Updating Metadata at Runtime

```typescript
// Update multiple fields
await eventHub.updateMetadata({
  activity: 'editing',
  selection: 'row123',
  isTyping: true,
});

// Update single field
await eventHub.updateMetadataField('activity', 'idle');

// Custom data
await eventHub.updateMetadata({
  customData: {
    currentFilter: 'active',
    zoom: 150,
    theme: 'dark',
  },
});
```

### Computed Metadata

```typescript
// Computed properties based on runtime state
const computeMetadata = (): Partial<RuntimeMetadata> => {
  return {
    activity: document.hidden ? 'idle' : 'viewing',
    isActive: !document.hidden,
    viewport: {
      x: window.scrollX,
      y: window.scrollY,
      width: window.innerWidth,
      height: window.innerHeight,
    },
    customData: {
      selectedRows: getSelectedRows(),
      expandedNodes: getExpandedNodes(),
      appliedFilters: getAppliedFilters(),
    },
  };
};

// Update computed metadata
setInterval(() => {
  eventHub.updateMetadata(computeMetadata());
}, 1000);
```

---

## Presence Matching

### Matching Strategies

#### 1. Exact Match

All fields must match exactly.

```typescript
// Configuration
{
  strategy: 'exact'
}

// Example: Page URLs
// User A: /dashboard?orgUnit=OU123&period=202401
// User B: /dashboard?orgUnit=OU123&period=202401
// Result: MATCH ✓

// User C: /dashboard?orgUnit=OU124&period=202401
// Result: NO MATCH ✗
```

**Use cases:**
- Page presence (URL-based)
- Exact state matching
- Record-specific contexts

#### 2. Partial Match

Only specified fields must match.

```typescript
// Configuration
{
  strategy: 'partial',
  fields: ['reportId', 'country', 'year']
}

// Example: Report contexts
// User A: { reportId: 'abc123', country: 'Kenya', year: 2024, version: 1 }
// User B: { reportId: 'abc123', country: 'Kenya', year: 2024, version: 2 }
// Result: MATCH ✓ (version differs but not in fields array)

// User C: { reportId: 'abc123', country: 'Kenya', year: 2025 }
// Result: NO MATCH ✗ (year differs)
```

**Use cases:**
- Report presence (ignore version/filter changes)
- Dashboard presence (ignore view changes)
- Record presence (ignore scroll position)

#### 3. Wildcard Match

Support glob patterns for flexible matching.

```typescript
// Configuration
{
  strategy: 'wildcard',
  pattern: '/dhis-web-*/index.html*'
}

// Example
// User A: /dhis-web-myapp/index.html?orgUnit=OU123
// User B: /dhis-web-otherapp/index.html?period=202401
// Result: MATCH ✓ (both match pattern)
```

**Use cases:**
- Multi-module applications
- Version-agnostic matching
- Environment-independent matching

#### 4. Weighted Match

Fields have different importance levels.

```typescript
// Configuration
{
  strategy: 'weighted',
  fields: {
    reportId: { weight: 1.0, required: true },      // Must match
    country: { weight: 0.8, required: true },       // Must match
    year: { weight: 0.5, required: false },         // Optional
    version: { weight: 0.1, required: false },      // Nice-to-have
  },
  threshold: 0.8  // Match if weighted score >= 80%
}

// Example
// User A: { reportId: 'abc123', country: 'Kenya', year: 2024, version: 1 }
// User B: { reportId: 'abc123', country: 'Kenya', year: 2025, version: 2 }
// Score: 1.0 + 0.8 + 0.0 + 0.0 = 1.8 / 2.4 = 0.75 (below threshold)
// Result: NO MATCH ✗

// User C: { reportId: 'abc123', country: 'Kenya', year: 2024, version: 2 }
// Score: 1.0 + 0.8 + 0.5 + 0.0 = 2.3 / 2.4 = 0.96 (above threshold)
// Result: MATCH ✓
```

**Use cases:**
- Complex hierarchical matching
- Progressive narrowing of context
- Fuzzy location awareness

#### 5. Custom Match Function

Application-defined matching logic.

```typescript
// Configuration
{
  strategy: 'custom',
  matcher: (current, previous) => {
    // Match if same report AND same country
    // Ignore version and year differences
    return current.reportId === previous.reportId &&
           current.country === previous.country;
  }
}

// Or with options
{
  strategy: 'custom',
  matcher: (current, previous, options) => {
    // Use user role for matching decisions
    if (options.user.role === 'admin') {
      // Admins see all reports
      return current.reportId === previous.reportId;
    } else {
      // Regular users must have exact match
      return JSON.stringify(current) === JSON.stringify(previous);
    }
  }
}
```

**Use cases:**
- Permission-based matching
- Time-based matching
- User-role-dependent matching
- Complex business logic

### Matching Configuration Examples

```typescript
// ═════════════════════════════════════════════════════════
// Example 1: DHIS2 Dashboard Presence
// ═════════════════════════════════════════════════════════

{
  name: 'DHIS2Dashboard',
  type: 'dhis2-dashboard',
  matching: {
    strategy: 'partial',
    fields: [
      'dashboardId',
      'organisationUnit',
    ],
    // Ignore: viewType, selectedChart, filters, zoom
  },
  expiration: 300000,
}

// Result: Users are "together" if on the same dashboard
// and organisation unit, regardless of filters or view


// ═════════════════════════════════════════════════════════
// Example 2: Report Run Context
// ═════════════════════════════════════════════════════════

{
  name: 'ReportRun',
  type: 'report-run',
  matching: {
    strategy: 'partial',
    fields: [
      'reportId',
      'country',
      'disease',
      'year',
      'ageGroup',
      'gender',
    ],
    // Ignore: version, timestamp, outputFormat
  },
}

// Result: Users with identical report parameters are together


// ═════════════════════════════════════════════════════════
// Example 3: Patient Record View
// ═════════════════════════════════════════════════════════

{
  name: 'PatientRecord',
  type: 'patient-record',
  matching: {
    strategy: 'custom',
    matcher: (current, previous) => {
      // Same patient record
      if (current.patientId !== previous.patientId) return false;
      
      // Same organisation unit
      if (current.orgUnit !== previous.orgUnit) return false;
      
      // Ignore: tab, scroll position, editing status
      return true;
    },
  },
}

// Result: Multiple users viewing/editing same patient


// ═════════════════════════════════════════════════════════
// Example 4: Page-Based Presence
// ═════════════════════════════════════════════════════════

{
  name: 'PageContext',
  type: 'page',
  matching: {
    strategy: 'exact',
    // Full URL including query parameters must match
  },
}

// Result: Users on exact same page, including filters


// ═════════════════════════════════════════════════════════
// Example 5: Collaborative Editing
// ═════════════════════════════════════════════════════════

{
  name: 'DocumentEdit',
  type: 'document-edit',
  matching: {
    strategy: 'custom',
    matcher: (current, previous, options) => {
      // Same document
      if (current.documentId !== previous.documentId) return false;
      
      // Check if user has edit permission
      if (!options.user.permissions.includes('edit')) {
        return false;  // Viewers don't see each other
      }
      
      return true;
    },
  },
  visibility: 'private',
}

// Result: Only editors can see each other in edit mode
```

---

## Integration Examples

### Example 1: React Dashboard

```typescript
// hooks/usePresence.ts
import { useEffect, useState } from 'react';
import { EventHub } from '@eventhub/client';

export function usePresence() {
  const [eventHub] = useState(() => new EventHub({
    url: process.env.REACT_APP_EVENTHUB_URL,
    token: () => getAuthToken(),
    
    contexts: [
      {
        name: 'DashboardContext',
        type: 'dashboard',
        matching: { strategy: 'exact' },
      },
    ],
    
    metadata: {
      userId: getCurrentUserId(),
      displayName: getCurrentUserName(),
      role: getCurrentUserRole(),
    },
  }));

  const [users, setUsers] = useState<Presence[]>([]);
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    eventHub.connect().then(() => setIsConnected(true));

    const handleJoined = (user: Presence) => {
      setUsers(prev => [...prev, user]);
    };

    const handleLeft = (user: Presence) => {
      setUsers(prev => prev.filter(u => u.userId !== user.userId));
    };

    eventHub.on('presence:joined', handleJoined);
    eventHub.on('presence:left', handleLeft);

    return () => {
      eventHub.off('presence:joined', handleJoined);
      eventHub.off('presence:left', handleLeft);
      eventHub.disconnect();
    };
  }, [eventHub]);

  return { users, isConnected, eventHub };
}

// components/PresenceIndicator.tsx
export function PresenceIndicator() {
  const { users, isConnected } = usePresence();

  return (
    <div className="presence-indicator">
      {isConnected && (
        <div className="users-present">
          {users.map(user => (
            <UserAvatar
              key={user.userId}
              name={user.metadata.displayName}
              role={user.metadata.role}
            />
          ))}
        </div>
      )}
    </div>
  );
}
```

### Example 2: Vue.js Report Viewer

```typescript
// composables/usePresence.ts
import { ref, onMounted, onUnmounted } from 'vue';
import { EventHub } from '@eventhub/client';

export function usePresence(reportConfig) {
  const eventHub = ref<EventHub | null>(null);
  const users = ref<Presence[]>([]);
  const isConnected = ref(false);

  onMounted(async () => {
    eventHub.value = new EventHub({
      url: import.meta.env.VITE_EVENTHUB_URL,
      token: () => getAuthToken(),
      
      contexts: [
        {
          name: 'ReportContext',
          type: 'report',
          matching: {
            strategy: 'partial',
            fields: ['reportId', 'country', 'year'],
          },
        },
      ],
    });

    await eventHub.value.connect();
    isConnected.value = true;

    // Join report context
    await eventHub.value.updateContext({
      type: 'ReportContext',
      data: reportConfig,
    });

    // Listen for presence changes
    eventHub.value.on('presence:joined', (user) => {
      users.value.push(user);
    });

    eventHub.value.on('presence:left', (user) => {
      users.value = users.value.filter(u => u.userId !== user.userId);
    });

    // Initial presence list
    const initialUsers = await eventHub.value.getUsersInContext();
    users.value = initialUsers.filter(u => u.userId !== getCurrentUserId());
  });

  onUnmounted(() => {
    if (eventHub.value) {
      eventHub.value.disconnect();
    }
  });

  return { users, isConnected };
}

// components/ReportPresence.vue
<template>
  <div class="report-presence">
    <div class="users-list">
      <div v-for="user in users" :key="user.userId" class="user-card">
        <div class="user-name">{{ user.metadata.displayName }}</div>
        <div class="user-role">{{ user.metadata.role }}</div>
        <div class="user-activity">{{ user.metadata.activity }}</div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { usePresence } from '@/composables/usePresence';

const props = defineProps({
  reportId: String,
  country: String,
  year: Number,
});

const { users } = usePresence({
  reportId: props.reportId,
  country: props.country,
  year: props.year,
});
</script>
```

### Example 3: Vanilla JavaScript DHIS2

```typescript
// js/eventhub-integration.js

class DHIS2PresenceManager {
  constructor(options = {}) {
    this.eventHub = null;
    this.options = {
      url: options.url || 'wss://api.example.com/eventhub',
      getToken: options.getToken || (() => dhis2.user.token),
      getUserId: options.getUserId || (() => dhis2.user.id),
      getUserName: options.getUserName || (() => dhis2.user.displayName),
      ...options,
    };
    
    this.initializeEventHub();
  }

  async initializeEventHub() {
    this.eventHub = new EventHub({
      url: this.options.url,
      token: () => this.options.getToken(),
      
      presenceUpdateInterval: 5000,
      presenceExpiration: 30000,
      heartbeatInterval: 10000,
      
      contexts: [
        {
          name: 'DHIS2Dashboard',
          type: 'dashboard',
          matching: {
            strategy: 'partial',
            fields: ['dashboardId', 'organisationUnit'],
          },
        },
        {
          name: 'DHIS2Report',
          type: 'report',
          matching: {
            strategy: 'partial',
            fields: ['reportId', 'criteria'],
          },
        },
      ],
      
      metadata: {
        userId: this.options.getUserId(),
        displayName: this.options.getUserName(),
        role: dhis2.user.role || 'user',
        language: dhis2.locale.current,
      },
      
      metadataProviders: [
        {
          key: 'activity',
          get: () => this.getActivityStatus(),
          updateInterval: 2000,
        },
      ],
    });

    await this.eventHub.connect();
    this.attachEventListeners();
  }

  getActivityStatus() {
    const formName = document.querySelector('[data-app-name]')?.
                     getAttribute('data-app-name');
    if (!formName) return 'viewing';
    
    const inputs = document.querySelectorAll('input:focus, textarea:focus');
    return inputs.length > 0 ? 'editing' : 'viewing';
  }

  attachEventListeners() {
    this.eventHub.on('presence:joined', (user) => {
      this.showNotification(
        `${user.metadata.displayName} joined`
      );
    });

    this.eventHub.on('presence:left', (user) => {
      this.showNotification(
        `${user.metadata.displayName} left`
      );
    });
  }

  async navigateTo(dashboard, options = {}) {
    await this.eventHub.updateContext({
      type: 'DHIS2Dashboard',
      data: {
        dashboardId: dashboard.id,
        organisationUnit: options.organisationUnit,
      },
    });
  }

  async getOthersPresent() {
    return this.eventHub.getUsersInContext()
      .filter(u => u.userId !== this.options.getUserId());
  }

  showNotification(message) {
    dhis2.notification.show({
      text: message,
      style: 'info',
      duration: 3000,
    });
  }
}

// Usage
const presenceManager = new DHIS2PresenceManager({
  url: 'wss://api.example.com/eventhub',
  getToken: () => localStorage.getItem('dhis2_token'),
});

// When navigating to a dashboard
presenceManager.navigateTo(dashboard, { organisationUnit: 'OU123' });

// Get who else is viewing
const others = await presenceManager.getOthersPresent();
console.log(`${others.length} other users present`);
```

### Example 4: Node.js Backend Integration

```typescript
// server/eventhub-service.ts
import { EventHub } from '@eventhub/server';
import { Redis } from 'redis';

export class EventHubService {
  private eventHub: EventHub;
  private redis: Redis;

  constructor() {
    this.redis = new Redis(process.env.REDIS_URL);
    
    this.eventHub = new EventHub({
      url: process.env.EVENTHUB_URL,
      token: () => this.getServerToken(),
      
      // Server-side storage
      storage: {
        get: async (key) => this.redis.get(key),
        set: async (key, value) => this.redis.set(key, value),
        delete: async (key) => this.redis.del(key),
      },
      
      contexts: [
        {
          name: 'DatasetEntry',
          type: 'dataset-entry',
          matching: {
            strategy: 'partial',
            fields: ['datasetId', 'organisationUnit', 'period'],
          },
        },
      ],
    });
  }

  async getServerToken(): Promise<string> {
    const response = await fetch('http://localhost/api/auth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientId: process.env.EVENTHUB_CLIENT_ID,
        clientSecret: process.env.EVENTHUB_CLIENT_SECRET,
      }),
    });
    const { token } = await response.json();
    return token;
  }

  async notifyPresenceChange(event: PresenceEvent) {
    // Broadcast to webhooks
    const webhooks = await this.redis.get(
      `webhooks:presence:${event.context}`
    );
    
    if (webhooks) {
      for (const webhook of JSON.parse(webhooks)) {
        await fetch(webhook.url, {
          method: 'POST',
          body: JSON.stringify(event),
        });
      }
    }
  }

  async getPresenceReport(datasetId: string): Promise<PresenceReport> {
    const context = `dataset-entry:${datasetId}`;
    const users = await this.eventHub.getUsersInContextByIdentity(context);
    
    return {
      datasetId,
      totalUsers: users.length,
      editors: users.filter(u => u.metadata.role === 'editor'),
      viewers: users.filter(u => u.metadata.role === 'viewer'),
      lastUpdated: new Date(),
    };
  }
}
```

---

## Security

### Authentication

#### JWT Token Strategy

```typescript
const config: EventHubConfig = {
  url: 'wss://api.example.com/eventhub',
  
  // Function to get token
  token: async () => {
    const response = await fetch('/api/auth/token');
    const { accessToken } = await response.json();
    return accessToken;
  },
  
  // Token validation (server-side)
  auth: {
    validate: async (token: string) => {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      return {
        userId: decoded.sub,
        permissions: decoded.permissions,
      };
    },
    
    // Token refresh strategy
    shouldRefresh: (expiresIn: number) => expiresIn < 300000,  // Refresh if < 5min left
    
    refresh: async (token: string) => {
      const response = await fetch('/api/auth/refresh', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const { accessToken } = await response.json();
      return accessToken;
    },
  },
};
```

#### Session-Based Authentication

```typescript
const config: EventHubConfig = {
  url: 'wss://api.example.com/eventhub',
  
  token: () => {
    // Token stored in HTTP-only cookie by server
    // Browser sends it automatically with WebSocket connection
    return 'session-token-from-cookie';
  },
};
```

### Authorization

#### Role-Based Presence Visibility

```typescript
// Server configuration
{
  contexts: [
    {
      name: 'DashboardContext',
      type: 'dashboard',
      visibility: 'authenticated',  // Only logged-in users see presence
      
      authorization: {
        join: async (user, context) => {
          // User must have view permission on dashboard
          return await checkPermission(user.id, context.dashboardId, 'view');
        },
        
        list: async (user, context) => {
          // User must have edit permission to see other editors
          if (user.role === 'viewer') {
            return false;  // Viewers don't see other users
          }
          return true;
        },
      },
    },
  ],
}
```

#### Permission-Based Context Matching

```typescript
{
  strategy: 'custom',
  matcher: (current, previous, options) => {
    const user = options.user;
    
    // Admin: see all users
    if (user.role === 'admin') {
      return current.datasetId === previous.datasetId;
    }
    
    // Editor: see other editors in same dataset
    if (user.role === 'editor') {
      return current.datasetId === previous.datasetId &&
             previous.metadata.role === 'editor';
    }
    
    // Viewer: see no one
    return false;
  },
}
```

### Data Privacy

#### Metadata Filtering

```typescript
// Only expose safe metadata
const metadataFilter = (metadata: RuntimeMetadata, viewer: User) => {
  const filtered = { ...metadata };
  
  // Always hide IP address or device info
  delete filtered.ipAddress;
  delete filtered.deviceInfo;
  
  // Admins see everything
  if (viewer.role === 'admin') {
    return filtered;
  }
  
  // Regular users see only public fields
  return {
    userId: filtered.userId,
    displayName: filtered.displayName,
    role: filtered.role,
    activity: filtered.activity,
    language: filtered.language,
  };
};
```

#### Encrypted Metadata

```typescript
import crypto from 'crypto';

const encryptMetadata = (metadata: RuntimeMetadata, key: string) => {
  const cipher = crypto.createCipher('aes-256-cbc', key);
  let encrypted = cipher.update(JSON.stringify(metadata), 'utf8', 'hex');
  encrypted += cipher.final('hex');
  return encrypted;
};

const config: EventHubConfig = {
  url: 'wss://api.example.com/eventhub',
  
  plugins: [
    {
      name: 'EncryptionPlugin',
      on: (hook, handler) => {
        if (hook === 'before-metadata-send') {
          handler(async (metadata) => {
            return encryptMetadata(metadata, process.env.ENCRYPTION_KEY);
          });
        }
      },
    },
  ],
};
```

### Presence Visibility

#### Anonymous Users

```typescript
{
  contexts: [
    {
      name: 'PublicDashboard',
      type: 'dashboard',
      visibility: 'public',  // Visible to anonymous users
      
      // But don't broadcast identity
      anonymize: (user) => ({
        userId: generateAnonymousId(),  // Random ID
        displayName: `Guest ${Math.random()}`,
        role: 'guest',
        // Hide personal info
      }),
    },
  ],
}
```

#### Private Contexts

```typescript
{
  contexts: [
    {
      name: 'PrivateReport',
      type: 'report',
      visibility: 'private',  // Only visible to owner and authorized users
      
      canSee: async (viewer: User, user: Presence) => {
        // Can only see yourself and team members
        if (viewer.id === user.userId) return true;
        return viewer.team === user.metadata.team;
      },
    },
  ],
}
```

---

## Performance & Scaling

### Performance Targets

| Metric | Target | Notes |
|--------|--------|-------|
| **Presence Update Latency** | < 100ms | Time to broadcast presence change |
| **Context Switch Latency** | < 200ms | Time to leave one, join another |
| **Heartbeat Overhead** | < 1% CPU | Per connected user |
| **Memory per Connection** | ~10KB | Baseline per connected client |
| **Concurrent Users** | 10,000+ | On single server |
| **Presence List Size** | 1000+ | Users in single context |

### Connection Configuration

```typescript
const config: EventHubConfig = {
  url: 'wss://api.example.com/eventhub',
  
  // Reconnection strategy
  reconnect: true,
  reconnectDelay: 1000,       // Start at 1 second
  reconnectMaxDelay: 30000,   // Cap at 30 seconds
  reconnectAttempts: 10,      // Give up after 10 attempts
  
  // Presence update tuning
  presenceUpdateInterval: 5000,    // Update presence every 5 seconds
  presenceExpiration: 30000,       // Mark inactive after 30 seconds
  heartbeatInterval: 10000,        // Send heartbeat every 10 seconds
  
  // Batch updates for efficiency
  batchUpdates: true,
  batchSize: 100,              // Max updates per batch
  batchInterval: 100,          // Send batch every 100ms
};
```

### Heartbeat Optimization

```typescript
// Intelligent heartbeat based on activity
const heartbeatStrategy = {
  active: 5000,        // Every 5 seconds if active
  idle: 30000,         // Every 30 seconds if idle
  inactive: 60000,     // Every 60 seconds if inactive
};

// Server side: detect user activity
const isUserActive = (user: Presence) => {
  const timeSinceLastActivity = Date.now() - user.lastActivity.getTime();
  return timeSinceLastActivity < 30000;  // Active if activity within 30 seconds
};
```

### Memory Management

```typescript
// Automatic cleanup of inactive users
{
  expiration: {
    inactive: 300000,        // Remove inactive users after 5 minutes
    idle: 600000,            // Mark as idle after 10 minutes
    checkInterval: 30000,    // Check every 30 seconds
  },
  
  // Limit context size
  maxUsersPerContext: 1000,
  evictionPolicy: 'lru',     // Evict least recently used
}
```

### Horizontal Scaling

#### Redis Pub/Sub for Distribution

```typescript
import { EventHub } from '@eventhub/server';
import { Redis } from 'redis';
import { createAdapter } from '@eventhub/redis-adapter';

const redis = new Redis(process.env.REDIS_URL);

const eventHub = new EventHub({
  url: process.env.EVENTHUB_URL,
  
  // Use Redis for distributed pub/sub
  adapter: createAdapter({
    redis,
    channel: 'eventhub:',
  }),
  
  // Sticky sessions for load balancing
  sessionAffinity: true,
  sessionAffinityKey: 'session-id',
});
```

#### Load Balancer Configuration

```nginx
# NGINX load balancer with sticky sessions
upstream eventhub {
  # Hash by session cookie for sticky sessions
  hash $session_id consistent;
  
  server eventhub-1.example.com:8080;
  server eventhub-2.example.com:8080;
  server eventhub-3.example.com:8080;
}

server {
  listen 443 ssl;
  server_name api.example.com;
  
  location /eventhub {
    proxy_pass http://eventhub;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    
    # Sticky session cookie
    proxy_cookie_path / "/";
    proxy_cookie_flags ~ secure httponly samesite=strict;
  }
}
```

### Monitoring and Observability

```typescript
// Metrics collection
const metrics = {
  activeConnections: () => eventHub.getConnectionCount(),
  contextCount: () => eventHub.getContextCount(),
  averageContextSize: () => {
    const contexts = eventHub.getContexts();
    const total = contexts.reduce((sum, ctx) => sum + ctx.users.length, 0);
    return total / contexts.length;
  },
  presenceUpdateLatency: () => eventHub.getLatencyStats(),
  errorRate: () => eventHub.getErrorStats(),
};

// Export metrics for monitoring
export async function metricsEndpoint() {
  return {
    activeConnections: metrics.activeConnections(),
    contextCount: metrics.contextCount(),
    averageContextSize: metrics.averageContextSize(),
    ...metrics.presenceUpdateLatency(),
    ...metrics.errorRate(),
  };
}
```

---

## Deployment

### Single Server Deployment

```bash
# Install
npm install @eventhub/server

# Start server
npm start

# Environment variables
EVENTHUB_PORT=8080
EVENTHUB_WS_URL=wss://api.example.com/eventhub
JWT_SECRET=your-secret-key
```

### Docker Deployment

```dockerfile
# Dockerfile
FROM node:18-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --only=production

COPY . .

EXPOSE 8080

CMD ["npm", "start"]
```

```yaml
# docker-compose.yml
version: '3.8'

services:
  eventhub:
    build: .
    ports:
      - "8080:8080"
    environment:
      EVENTHUB_PORT: 8080
      JWT_SECRET: ${JWT_SECRET}
      REDIS_URL: redis://redis:6379
    depends_on:
      - redis

  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"

  nginx:
    image: nginx:alpine
    ports:
      - "443:443"
    volumes:
      - ./nginx.conf:/etc/nginx/nginx.conf
    depends_on:
      - eventhub
```

### Kubernetes Deployment

```yaml
# deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: eventhub
spec:
  replicas: 3
  selector:
    matchLabels:
      app: eventhub
  template:
    metadata:
      labels:
        app: eventhub
    spec:
      containers:
      - name: eventhub
        image: eventhub:latest
        ports:
        - containerPort: 8080
        env:
        - name: EVENTHUB_PORT
          value: "8080"
        - name: JWT_SECRET
          valueFrom:
            secretKeyRef:
              name: eventhub-secrets
              key: jwt-secret
        - name: REDIS_URL
          value: "redis://redis:6379"
        resources:
          requests:
            memory: "256Mi"
            cpu: "250m"
          limits:
            memory: "512Mi"
            cpu: "500m"
        livenessProbe:
          httpGet:
            path: /health
            port: 8080
          initialDelaySeconds: 30
          periodSeconds: 10

---
apiVersion: v1
kind: Service
metadata:
  name: eventhub-service
spec:
  selector:
    app: eventhub
  ports:
  - protocol: TCP
    port: 8080
    targetPort: 8080
  type: LoadBalancer

---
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
  maxReplicas: 10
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
```

### Cloud Deployment (AWS Example)

```typescript
// AWS Lambda + API Gateway
import { APIGatewayProxyHandler } from 'aws-lambda';
import { EventHub } from '@eventhub/aws';

const eventHub = new EventHub({
  url: process.env.EVENTHUB_URL,
  storage: new DynamoDBStorage({
    tableName: 'eventhub-presence',
  }),
  adapter: new SQSAdapter({
    queueUrl: process.env.SQS_QUEUE_URL,
  }),
});

export const handler: APIGatewayProxyHandler = async (event) => {
  return {
    statusCode: 200,
    body: JSON.stringify({ connected: true }),
  };
};
```

---

## Extensibility

### Custom Context Resolver

```typescript
class CustomContextResolver implements ContextResolver {
  async resolveContext(data: unknown): Promise<Context> {
    // Custom logic to determine context
    const context = {
      type: 'CustomContext',
      identity: this.generateIdentity(data),
      namespace: 'myapp',
    };
    return context;
  }

  private generateIdentity(data: unknown): string {
    // Application-specific identity generation
    return JSON.stringify(data);
  }
}

// Register resolver
eventHub.registerContextResolver(new CustomContextResolver());
```

### Custom Presence Matcher

```typescript
class CustomPresenceMatcher implements PresenceMatcher {
  match(user1: Presence, user2: Presence): boolean {
    // Custom matching logic
    return user1.context.identity === user2.context.identity &&
           user1.metadata.role === user2.metadata.role;
  }
}

eventHub.registerMatcher(new CustomPresenceMatcher());
```

### Custom Metadata Provider

```typescript
class ApplicationMetadataProvider implements MetadataProvider {
  key = 'applicationState';
  updateInterval = 1000;

  async get(): Promise<unknown> {
    return {
      currentScreen: getCurrentScreenName(),
      selectedItems: getSelectedItems(),
      appliedFilters: getAppliedFilters(),
    };
  }
}

eventHub.registerMetadataProvider(new ApplicationMetadataProvider());
```

### Custom Storage Provider

```typescript
class CustomStorageProvider implements StorageProvider {
  async get(key: string): Promise<string | null> {
    // Custom storage logic (database, cache, etc.)
    return db.get(key);
  }

  async set(key: string, value: string): Promise<void> {
    await db.set(key, value);
  }

  async delete(key: string): Promise<void> {
    await db.delete(key);
  }
}

eventHub.registerStorageProvider(new CustomStorageProvider());
```

### Plugins and Interceptors

```typescript
interface EventHubPlugin {
  name: string;
  version: string;
  
  hooks: {
    beforeConnect?: (config: EventHubConfig) => Promise<void>;
    afterConnect?: () => Promise<void>;
    beforeJoinContext?: (context: Context) => Promise<void>;
    afterJoinContext?: (context: Context) => Promise<void>;
    beforeMetadataUpdate?: (metadata: RuntimeMetadata) => Promise<RuntimeMetadata>;
    afterMetadataUpdate?: (metadata: RuntimeMetadata) => Promise<void>;
  };
}

// Example: Logging plugin
class LoggingPlugin implements EventHubPlugin {
  name = 'LoggingPlugin';
  version = '1.0.0';

  hooks = {
    beforeJoinContext: async (context) => {
      console.log(`Joining context: ${context.type}`);
    },
    afterMetadataUpdate: async (metadata) => {
      console.log(`Metadata updated:`, metadata);
    },
  };
}

eventHub.registerPlugin(new LoggingPlugin());
```

---

## Best Practices

### ✅ DO

**Use partial matching for flexible contexts**
```typescript
{
  strategy: 'partial',
  fields: ['reportId', 'country'],  // Match on these
}
// ✓ Allows version/filter changes without context switch
```

**Update metadata frequently for accurate activity tracking**
```typescript
metadataProviders: [
  {
    key: 'activity',
    updateInterval: 1000,  // Every second
  },
]
// ✓ Users see accurate real-time activity
```

**Use debouncing for high-frequency updates**
```typescript
{
  key: 'viewport',
  updateInterval: 500,
  debounce: 200,  // Don't send more than once per 200ms
}
// ✓ Reduces network traffic
```

**Implement graceful reconnection**
```typescript
reconnect: true,
reconnectDelay: 1000,
reconnectAttempts: 10,
// ✓ Handles network interruptions smoothly
```

**Monitor presence metrics**
```typescript
const stats = await eventHub.getPresenceStats();
console.log(`${stats.activeUsers} active, ${stats.totalUsers} total`);
// ✓ Track health and performance
```

### ❌ DON'T

**Don't use exact matching for dynamic state**
```typescript
// ❌ BAD: Full URL with all parameters
{
  strategy: 'exact',  // Will switch context for every filter change
}

// ✅ GOOD: Partial matching
{
  strategy: 'partial',
  fields: ['reportId', 'country'],  // Stable identifiers
}
```

**Don't publish sensitive data in metadata**
```typescript
// ❌ BAD
await eventHub.updateMetadata({
  customData: {
    password: '123456',
    apiKey: 'secret-key',
  },
});

// ✅ GOOD
await eventHub.updateMetadata({
  customData: {
    role: 'editor',
    theme: 'dark',
  },
});
```

**Don't poll for presence changes**
```typescript
// ❌ BAD: Polling
setInterval(async () => {
  const users = await eventHub.getUsersInContext();
  updateUI(users);
}, 1000);

// ✅ GOOD: Event listeners
eventHub.on('presence:joined', (user) => updateUI());
eventHub.on('presence:left', (user) => updateUI());
```

**Don't ignore connection errors**
```typescript
// ❌ BAD
try {
  await eventHub.connect();
} catch (error) {
  // Silently ignore
}

// ✅ GOOD
try {
  await eventHub.connect();
} catch (error) {
  console.error('Failed to connect:', error);
  showErrorToUser('Unable to load presence');
}
```

**Don't retain large metadata objects**
```typescript
// ❌ BAD: Store entire application state
await eventHub.updateMetadata({
  appState: entireApplicationState,  // Too much data
});

// ✅ GOOD: Store only relevant metadata
await eventHub.updateMetadata({
  activity: 'editing',
  selection: 'row123',
  // Just what's needed for presence
});
```

---

## Troubleshooting

### Connection Issues

**Problem**: WebSocket connection fails

**Solution**:
```typescript
eventHub.on('error', (error) => {
  console.error('Connection error:', error);
  
  if (error.code === 'UNAUTHORIZED') {
    // Token invalid, refresh it
    const newToken = await refreshToken();
    await eventHub.reconnect(newToken);
  }
});
```

**Problem**: Frequent reconnections

**Solution**:
```typescript
// Check network stability
const connectionHealth = {
  reconnectCount: 0,
  lastReconnectTime: Date.now(),
};

eventHub.on('reconnected', () => {
  connectionHealth.reconnectCount++;
  connectionHealth.lastReconnectTime = Date.now();
  
  // If reconnecting too frequently, check network
  if (connectionHealth.reconnectCount > 5) {
    console.warn('Frequent reconnections detected');
  }
});

// Increase reconnect delays for unstable networks
const config: EventHubConfig = {
  reconnectDelay: 3000,      // Start at 3 seconds
  reconnectMaxDelay: 60000,  // Cap at 60 seconds
  reconnectAttempts: 20,     // More attempts
};
```

### Presence Not Updating

**Problem**: Users don't see presence changes

**Solution**:
```typescript
// Check if context is being tracked
console.log('Current context:', eventHub.getCurrentContext());

// Verify metadata is being sent
eventHub.on('metadata:sent', (metadata) => {
  console.log('Metadata sent:', metadata);
});

// Check event listeners
eventHub.on('presence:joined', (user) => {
  console.log('User joined:', user);
});
```

**Problem**: Presence expires too quickly

**Solution**:
```typescript
// Increase heartbeat frequency
const config: EventHubConfig = {
  heartbeatInterval: 5000,      // Every 5 seconds (not 10)
  presenceExpiration: 60000,    // 60 seconds before marking inactive
};

// Verify metadata providers are running
eventHub.on('metadata:updated', (metadata) => {
  console.log('Metadata update interval working');
});
```

### Performance Issues

**Problem**: High latency for presence updates

**Solution**:
```typescript
// Reduce update intervals
const config: EventHubConfig = {
  presenceUpdateInterval: 2000,  // Update every 2 seconds
  batchUpdates: true,
  batchSize: 50,
  batchInterval: 50,  // Send batches more frequently
};

// Monitor latency
eventHub.on('latency:measured', (latency) => {
  console.log(`Presence latency: ${latency}ms`);
  if (latency > 500) {
    console.warn('High latency detected');
  }
});
```

**Problem**: Memory usage grows unbounded

**Solution**:
```typescript
// Configure automatic cleanup
const config: EventHubConfig = {
  expiration: {
    inactive: 300000,     // Remove inactive after 5 minutes
    checkInterval: 60000, // Check every 60 seconds
  },
  maxUsersPerContext: 1000,
  evictionPolicy: 'lru',
};

// Monitor memory usage
setInterval(() => {
  const usage = process.memoryUsage();
  console.log(`Memory: ${Math.round(usage.heapUsed / 1024 / 1024)}MB`);
}, 10000);
```

---

## Configuration Examples by Use Case

### Use Case 1: DHIS2 Multi-Dashboard Environment

```typescript
const config: EventHubConfig = {
  url: 'wss://dhis2.example.com/eventhub',
  token: () => dhis2.user.apiToken,
  
  contexts: [
    // Dashboard presence
    {
      name: 'DashboardPresence',
      type: 'dashboard',
      matching: {
        strategy: 'partial',
        fields: ['dashboardId', 'organisationUnitId'],
      },
      expiration: 300000,
      maxUsers: 50,
      visibility: 'authenticated',
    },
    
    // Report presence
    {
      name: 'ReportPresence',
      type: 'report',
      matching: {
        strategy: 'partial',
        fields: ['reportId', 'criteria'],
      },
      expiration: 600000,
      visibility: 'authenticated',
    },
  ],
  
  metadata: {
    userId: dhis2.user.id,
    displayName: dhis2.user.displayName,
    role: dhis2.user.userCredentials.userRoles[0].name,
    organisation: dhis2.user.organisationUnits[0].name,
  },
  
  metadataProviders: [
    {
      key: 'activity',
      get: () => getDHIS2Activity(),
      updateInterval: 2000,
    },
  ],
};
```

### Use Case 2: Real-Time Report Collaboration

```typescript
const config: EventHubConfig = {
  url: 'wss://api.example.com/eventhub',
  
  contexts: [
    {
      name: 'ReportEditor',
      type: 'report-editor',
      matching: {
        strategy: 'partial',
        fields: ['reportId', 'version'],
      },
      authorization: {
        join: async (user, context) => {
          return hasEditAccess(user, context.reportId);
        },
      },
    },
  ],
  
  metadata: {
    userId: getCurrentUserId(),
    displayName: getCurrentUserName(),
    role: 'editor',
    isReadOnly: false,
  },
  
  metadataProviders: [
    {
      key: 'editing',
      get: () => getEditingStatus(),
      updateInterval: 500,
    },
    {
      key: 'selection',
      get: () => getSelectedContent(),
      updateInterval: 500,
    },
    {
      key: 'cursorPosition',
      get: () => getCursorPosition(),
      updateInterval: 100,
    },
  ],
};
```

### Use Case 3: Global Health System Monitoring

```typescript
const config: EventHubConfig = {
  url: 'wss://ghs.example.com/eventhub',
  
  presenceUpdateInterval: 10000,     // 10 seconds for large scale
  presenceExpiration: 120000,        // 2 minutes
  heartbeatInterval: 30000,          // 30 seconds
  
  contexts: [
    {
      name: 'DatasetEntry',
      type: 'dataset-entry',
      matching: {
        strategy: 'partial',
        fields: ['datasetId', 'organisationUnit', 'period'],
      },
      maxUsers: 100,
      visibility: 'authenticated',
    },
  ],
  
  storage: {
    backend: 'redis',
    ttl: 300000,  // 5 minutes
  },
};
```

---

## Summary

This guide provides comprehensive guidance for integrating EventHub into enterprise applications. Key takeaways:

1. **Flexible Matching**: Applications define what "the same place" means
2. **Pluggable Architecture**: Extend EventHub with custom resolvers, matchers, and providers
3. **Security First**: JWT, role-based visibility, and data privacy by default
4. **Performance at Scale**: Support thousands of concurrent users with proper configuration
5. **Production Ready**: Deploy on Docker, Kubernetes, or cloud platforms

For questions or contributions, refer to the official EventHub documentation and community forums.

---

**EventHub Developer Integration Guide**  
*Version 1.0.0*  
*Last Updated: June 2024*
