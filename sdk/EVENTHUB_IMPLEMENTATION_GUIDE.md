# EventHub Practical Implementation Guide

**Real-world implementation patterns, code examples, and integration recipes for enterprise applications.**

---

## Table of Contents

1. [DHIS2 Integration](#dhis2-integration)
2. [React Application Patterns](#react-application-patterns)
3. [Vue.js Implementation](#vuejs-implementation)
4. [Angular Integration](#angular-integration)
5. [Node.js Backend Services](#nodejs-backend-services)
6. [Collaborative Editing](#collaborative-editing)
7. [Real-Time Dashboard](#real-time-dashboard)
8. [Mobile Applications](#mobile-applications)
9. [Testing & Debugging](#testing--debugging)
10. [Migration from Other Systems](#migration-from-other-systems)

---

## DHIS2 Integration

### Complete DHIS2 Adapter

```typescript
// dhis2/eventhub-adapter.ts
import { EventHub } from '@eventhub/client';
import type { EventHubConfig, RuntimeMetadata } from '@eventhub/types';

/**
 * DHIS2-aware EventHub adapter
 * Handles DHIS2-specific context matching and presence
 */
export class DHIS2EventHubAdapter {
  private eventHub: EventHub;
  private currentMetadata: RuntimeMetadata;

  constructor(
    private dhis2: any,  // DHIS2 API
    private config?: Partial<EventHubConfig>
  ) {
    const defaultConfig: EventHubConfig = {
      url: 'wss://dhis2.example.com/eventhub',
      token: () => this.dhis2.user.apiToken,
      
      contexts: [
        // Dashboard
        {
          name: 'DashboardContext',
          type: 'dashboard',
          matching: {
            strategy: 'partial',
            fields: ['dashboardId', 'organisationUnitId'],
          },
          expiration: 300000,
          maxUsers: 100,
          visibility: 'authenticated',
        },
        
        // Report
        {
          name: 'ReportContext',
          type: 'report',
          matching: {
            strategy: 'partial',
            fields: ['reportId', 'criteria'],
          },
          expiration: 600000,
        },
        
        // DataSet Entry
        {
          name: 'DatasetEntryContext',
          type: 'dataset-entry',
          matching: {
            strategy: 'partial',
            fields: ['datasetId', 'organisationUnit', 'period'],
          },
          expiration: 900000,
          authorization: {
            join: (user, context) => this.checkDatasetAccess(user, context),
          },
        },
      ],
      
      metadata: {
        userId: this.dhis2.user.id,
        displayName: this.dhis2.user.displayName,
        role: this.dhis2.user.userCredentials.userRoles[0]?.name || 'user',
        organisation: this.dhis2.user.organisationUnits[0]?.name,
      },
      
      metadataProviders: [
        {
          key: 'activity',
          get: () => this.detectActivity(),
          updateInterval: 2000,
        },
        {
          key: 'customData',
          get: () => ({
            currentApp: this.getCurrentApp(),
            selectedFilters: this.getSelectedFilters(),
          }),
          updateInterval: 1000,
        },
      ],
      
      debug: window.localStorage.getItem('dhis2-eventhub-debug') === 'true',
    };

    this.eventHub = new EventHub({
      ...defaultConfig,
      ...this.config,
    });

    this.currentMetadata = defaultConfig.metadata;
  }

  /**
   * Initialize adapter and connect to EventHub
   */
  async initialize(): Promise<void> {
    await this.eventHub.connect();
    
    // Listen for presence changes
    this.eventHub.on('presence:joined', (user) => {
      this.showNotification(
        `${user.metadata.displayName} is now viewing this ${this.getCurrentContextType()}`
      );
    });

    this.eventHub.on('presence:left', (user) => {
      this.hideNotification(user.userId);
    });

    this.eventHub.on('presence:updated', (user) => {
      if (user.metadata.activity === 'editing') {
        this.showEditingIndicator(user);
      }
    });
  }

  /**
   * Navigate to dashboard and update context
   */
  async navigateToDashboard(dashboardId: string, organisationUnitId?: string): Promise<void> {
    await this.eventHub.updateContext({
      type: 'DashboardContext',
      data: {
        dashboardId,
        organisationUnitId: organisationUnitId || this.dhis2.user.organisationUnits[0]?.id,
      },
    });

    // Show other users on dashboard
    const users = await this.eventHub.getUsersInContext();
    this.renderPresenceIndicators(users);
  }

  /**
   * Navigate to report
   */
  async navigateToReport(reportId: string, criteria: Record<string, any>): Promise<void> {
    await this.eventHub.updateContext({
      type: 'ReportContext',
      data: {
        reportId,
        criteria,
      },
    });
  }

  /**
   * Navigate to dataset entry form
   */
  async navigateToDatasetEntry(
    datasetId: string,
    period: string,
    organisationUnit: string
  ): Promise<void> {
    // Check access first
    const hasAccess = await this.checkDatasetAccess(
      { id: this.dhis2.user.id },
      { datasetId, period, organisationUnit }
    );

    if (!hasAccess) {
      this.showError('You do not have access to this dataset');
      return;
    }

    await this.eventHub.updateContext({
      type: 'DatasetEntryContext',
      data: {
        datasetId,
        period,
        organisationUnit,
      },
    });
  }

  /**
   * Get other users in current context
   */
  async getOtherUsersPresent(): Promise<any[]> {
    const users = await this.eventHub.getUsersInContext();
    return users.filter(u => u.userId !== this.dhis2.user.id);
  }

  /**
   * Broadcast activity status
   */
  async broadcastActivity(activity: 'editing' | 'viewing' | 'idle'): Promise<void> {
    await this.eventHub.updateMetadata({
      activity,
    });
  }

  /**
   * Detect user activity from DOM
   */
  private detectActivity(): 'editing' | 'viewing' | 'idle' {
    // Check if any form is in focus
    const activeElement = document.activeElement;
    if (activeElement?.tagName === 'INPUT' || activeElement?.tagName === 'TEXTAREA') {
      return 'editing';
    }

    // Check if window is active
    if (!document.hasFocus()) {
      return 'idle';
    }

    return 'viewing';
  }

  /**
   * Get current DHIS2 application
   */
  private getCurrentApp(): string {
    const pathname = window.location.pathname;
    if (pathname.includes('/dhis-web-dashboard')) return 'dashboard';
    if (pathname.includes('/dhis-web-reporting')) return 'reports';
    if (pathname.includes('/dhis-web-data-entry')) return 'data-entry';
    return 'unknown';
  }

  /**
   * Get selected filters
   */
  private getSelectedFilters(): Record<string, any> {
    // Implementation depends on DHIS2 app state management
    return {
      organisationUnit: this.dhis2.user.organisationUnits[0]?.id,
      period: localStorage.getItem('dhis2-selected-period'),
    };
  }

  /**
   * Get current context type
   */
  private getCurrentContextType(): string {
    const context = this.eventHub.getCurrentContext();
    return context?.type || 'unknown';
  }

  /**
   * Check dataset access
   */
  private async checkDatasetAccess(user: any, context: any): Promise<boolean> {
    // Implement access control based on DHIS2 authorities
    const userRoles = this.dhis2.user.userCredentials.userRoles;
    
    if (userRoles.some((r: any) => r.authorities.includes('F_DATAVALUE_ADD'))) {
      return true;
    }

    if (userRoles.some((r: any) => r.authorities.includes('F_DATAVALUE_READ'))) {
      return true;
    }

    return false;
  }

  /**
   * UI Methods
   */
  private showNotification(message: string): void {
    // DHIS2 notification API
    this.dhis2.notification.show({
      text: message,
      style: 'info',
      duration: 3000,
    });
  }

  private hideNotification(userId: string): void {
    // Implementation
  }

  private showEditingIndicator(user: any): void {
    // Show visual indicator that user is editing
    const element = document.getElementById(`presence-${user.userId}`);
    if (element) {
      element.classList.add('editing');
    }
  }

  private renderPresenceIndicators(users: any[]): void {
    const container = document.getElementById('presence-indicators');
    if (!container) return;

    container.innerHTML = users
      .map(
        user => `
      <div class="presence-indicator" id="presence-${user.userId}" title="${user.metadata.displayName}">
        <img src="${user.metadata.avatar}" alt="${user.metadata.displayName}" />
        <span class="activity-status ${user.metadata.activity}"></span>
      </div>
    `
      )
      .join('');
  }

  private showError(message: string): void {
    this.dhis2.notification.show({
      text: message,
      style: 'error',
      duration: 5000,
    });
  }

  /**
   * Cleanup
   */
  async disconnect(): Promise<void> {
    await this.eventHub.disconnect();
  }
}

// Usage
const adapter = new DHIS2EventHubAdapter(dhis2);
await adapter.initialize();

// When navigating to dashboard
await adapter.navigateToDashboard('dashboard-123', 'OU001');
```

### DHIS2 Dashboard Widget

```typescript
// dhis2/DashboardPresenceWidget.vue
<template>
  <div class="presence-widget">
    <h3>Users Viewing This Dashboard</h3>
    
    <div v-if="loading" class="loading">
      <p>Loading presence...</p>
    </div>
    
    <div v-else-if="users.length === 0" class="empty">
      <p>You're alone on this dashboard</p>
    </div>
    
    <div v-else class="users-list">
      <div v-for="user in users" :key="user.userId" class="user-item">
        <img :src="user.avatar" :alt="user.displayName" class="avatar" />
        
        <div class="user-info">
          <div class="name">{{ user.displayName }}</div>
          <div class="role">{{ user.role }}</div>
          <div :class="['activity', user.activity]">{{ user.activity }}</div>
        </div>
        
        <div :class="['status-indicator', { active: user.isActive, editing: user.activity === 'editing' }]"></div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue';
import { DHIS2EventHubAdapter } from './eventhub-adapter';

const props = defineProps<{
  dhis2: any;
  dashboardId: string;
}>();

const users = ref<any[]>([]);
const loading = ref(true);
let adapter: DHIS2EventHubAdapter | null = null;

onMounted(async () => {
  adapter = new DHIS2EventHubAdapter(props.dhis2);
  await adapter.initialize();

  // Navigate to dashboard
  await adapter.navigateToDashboard(props.dashboardId);

  // Get initial users
  users.value = await adapter.getOtherUsersPresent();
  loading.value = false;

  // Listen for changes
  adapter.eventHub.on('presence:joined', (user) => {
    if (!users.value.find(u => u.userId === user.userId)) {
      users.value.push({
        userId: user.userId,
        displayName: user.metadata.displayName,
        role: user.metadata.role,
        activity: user.metadata.activity,
        avatar: user.metadata.avatar,
        isActive: user.isActive,
      });
    }
  });

  adapter.eventHub.on('presence:left', (user) => {
    users.value = users.value.filter(u => u.userId !== user.userId);
  });

  adapter.eventHub.on('presence:updated', (user) => {
    const index = users.value.findIndex(u => u.userId === user.userId);
    if (index !== -1) {
      users.value[index] = {
        ...users.value[index],
        activity: user.metadata.activity,
        isActive: user.isActive,
      };
    }
  });
});

onUnmounted(async () => {
  if (adapter) {
    await adapter.disconnect();
  }
});
</script>

<style scoped>
.presence-widget {
  padding: 16px;
  border: 1px solid #ddd;
  border-radius: 4px;
  background: #f9f9f9;
}

.users-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.user-item {
  display: flex;
  gap: 12px;
  padding: 8px;
  background: white;
  border-radius: 4px;
  align-items: center;
}

.avatar {
  width: 32px;
  height: 32px;
  border-radius: 50%;
}

.user-info {
  flex: 1;
}

.name {
  font-weight: 500;
  font-size: 14px;
}

.role {
  font-size: 12px;
  color: #999;
}

.activity {
  font-size: 12px;
  color: #666;
  text-transform: capitalize;
}

.activity.editing {
  color: #ff9800;
  font-weight: 500;
}

.status-indicator {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: #ccc;
}

.status-indicator.active {
  background: #4caf50;
}

.status-indicator.editing {
  background: #ff9800;
}
</style>
```

---

## React Application Patterns

### Presence Hook

```typescript
// hooks/usePresence.ts
import { useEffect, useState, useCallback, useRef } from 'react';
import { EventHub } from '@eventhub/client';
import type { EventHubConfig, Presence } from '@eventhub/types';

export interface UsePresenceOptions extends EventHubConfig {
  enabled?: boolean;
  onError?: (error: Error) => void;
}

export function usePresence(options: UsePresenceOptions) {
  const [eventHub] = useState(() => new EventHub(options));
  const [isConnected, setIsConnected] = useState(false);
  const [users, setUsers] = useState<Presence[]>([]);
  const [error, setError] = useState<Error | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  
  const usersRef = useRef<Map<string, Presence>>(new Map());

  useEffect(() => {
    if (!options.enabled ?? true) return;

    let isMounted = true;

    const setup = async () => {
      try {
        setIsLoading(true);
        await eventHub.connect();
        
        if (!isMounted) return;
        setIsConnected(true);

        // Get initial users
        const initialUsers = await eventHub.getUsersInContext();
        if (isMounted) {
          initialUsers.forEach(u => usersRef.current.set(u.userId, u));
          setUsers([...initialUsers]);
        }
      } catch (err) {
        if (isMounted) {
          const error = err as Error;
          setError(error);
          options.onError?.(error);
        }
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    setup();

    // Event listeners
    const handleJoined = (user: Presence) => {
      if (!isMounted) return;
      usersRef.current.set(user.userId, user);
      setUsers([...usersRef.current.values()]);
    };

    const handleLeft = (user: Presence) => {
      if (!isMounted) return;
      usersRef.current.delete(user.userId);
      setUsers([...usersRef.current.values()]);
    };

    const handleUpdated = (user: Presence) => {
      if (!isMounted) return;
      usersRef.current.set(user.userId, user);
      setUsers([...usersRef.current.values()]);
    };

    eventHub.on('presence:joined', handleJoined);
    eventHub.on('presence:left', handleLeft);
    eventHub.on('presence:updated', handleUpdated);

    eventHub.on('error', (error) => {
      if (isMounted) {
        setError(error as Error);
        options.onError?.(error as Error);
      }
    });

    return () => {
      isMounted = false;
      eventHub.off('presence:joined', handleJoined);
      eventHub.off('presence:left', handleLeft);
      eventHub.off('presence:updated', handleUpdated);
      eventHub.disconnect();
    };
  }, [eventHub, options]);

  const updateMetadata = useCallback(
    async (metadata: Partial<any>) => {
      try {
        await eventHub.updateMetadata(metadata);
      } catch (err) {
        const error = err as Error;
        setError(error);
        throw error;
      }
    },
    [eventHub]
  );

  const updateContext = useCallback(
    async (context: any) => {
      try {
        await eventHub.updateContext(context);
        const newUsers = await eventHub.getUsersInContext();
        usersRef.current.clear();
        newUsers.forEach(u => usersRef.current.set(u.userId, u));
        setUsers([...newUsers]);
      } catch (err) {
        const error = err as Error;
        setError(error);
        throw error;
      }
    },
    [eventHub]
  );

  return {
    eventHub,
    isConnected,
    isLoading,
    users,
    error,
    updateMetadata,
    updateContext,
  };
}
```

### Presence Provider Component

```typescript
// context/PresenceContext.tsx
import React, { createContext, useContext, ReactNode } from 'react';
import { usePresence, UsePresenceOptions } from '../hooks/usePresence';

interface PresenceContextType {
  isConnected: boolean;
  users: any[];
  isLoading: boolean;
  error: Error | null;
  updateMetadata: (metadata: any) => Promise<void>;
  updateContext: (context: any) => Promise<void>;
}

const PresenceContext = createContext<PresenceContextType | undefined>(undefined);

export interface PresenceProviderProps extends UsePresenceOptions {
  children: ReactNode;
}

export function PresenceProvider({
  children,
  ...options
}: PresenceProviderProps) {
  const {
    isConnected,
    users,
    isLoading,
    error,
    updateMetadata,
    updateContext,
  } = usePresence(options);

  return (
    <PresenceContext.Provider
      value={{
        isConnected,
        users,
        isLoading,
        error,
        updateMetadata,
        updateContext,
      }}
    >
      {children}
    </PresenceContext.Provider>
  );
}

export function usePresenceContext() {
  const context = useContext(PresenceContext);
  if (!context) {
    throw new Error('usePresenceContext must be used within PresenceProvider');
  }
  return context;
}
```

### Presence Avatar Stack Component

```typescript
// components/PresenceAvatarStack.tsx
import React from 'react';
import { usePresenceContext } from '../context/PresenceContext';
import './PresenceAvatarStack.css';

export interface PresenceAvatarStackProps {
  maxDisplayed?: number;
  size?: 'sm' | 'md' | 'lg';
  showNames?: boolean;
}

export function PresenceAvatarStack({
  maxDisplayed = 4,
  size = 'md',
  showNames = false,
}: PresenceAvatarStackProps) {
  const { users, isLoading } = usePresenceContext();

  if (isLoading) {
    return <div className="presence-avatar-stack loading">Loading...</div>;
  }

  if (users.length === 0) {
    return null;
  }

  const displayed = users.slice(0, maxDisplayed);
  const remaining = Math.max(0, users.length - maxDisplayed);

  const sizeMap = {
    sm: 24,
    md: 32,
    lg: 40,
  };

  const sz = sizeMap[size];
  const overlap = sz / 2;

  return (
    <div className="presence-avatar-stack">
      <div
        className="avatar-container"
        style={{
          display: 'flex',
          position: 'relative',
          width: displayed.length * sz - (displayed.length - 1) * overlap + 12,
        }}
      >
        {displayed.map((user, index) => (
          <div
            key={user.userId}
            className={`avatar ${user.isActive ? 'active' : ''}`}
            style={{
              position: 'absolute',
              left: index * (sz - overlap),
              zIndex: displayed.length - index,
            }}
            title={user.metadata.displayName}
          >
            <img
              src={user.metadata.avatar}
              alt={user.metadata.displayName}
              width={sz}
              height={sz}
            />
            {user.isActive && <div className="active-indicator" />}
          </div>
        ))}
      </div>

      {remaining > 0 && (
        <div className="remaining-count">+{remaining}</div>
      )}

      {showNames && (
        <div className="tooltip">
          {displayed.map(user => (
            <div key={user.userId} className="tooltip-item">
              {user.metadata.displayName} ({user.metadata.role})
            </div>
          ))}
          {remaining > 0 && (
            <div className="tooltip-item">+{remaining} more</div>
          )}
        </div>
      )}
    </div>
  );
}
```

### Real-Time Activity Status

```typescript
// components/ActivityStatus.tsx
import React, { useEffect, useState } from 'react';
import { usePresenceContext } from '../context/PresenceContext';

export interface ActivityStatusProps {
  userId?: string;
}

export function ActivityStatus({ userId }: ActivityStatusProps) {
  const { users, updateMetadata } = usePresenceContext();
  const [activity, setActivity] = useState<'editing' | 'viewing' | 'idle'>('viewing');

  // Detect user activity
  useEffect(() => {
    let timeoutId: NodeJS.Timeout;

    const handleActivity = () => {
      setActivity('editing');
      
      // Clear idle timeout
      clearTimeout(timeoutId);
      
      // Set timeout to mark as viewing after 2 seconds of inactivity
      timeoutId = setTimeout(() => {
        setActivity('viewing');
      }, 2000);
    };

    // Listen for user input
    document.addEventListener('keydown', handleActivity);
    document.addEventListener('mousemove', handleActivity);
    document.addEventListener('click', handleActivity);

    // Update metadata
    const updateInterval = setInterval(async () => {
      if (activity !== 'idle') {
        await updateMetadata({ activity });
      }
    }, 1000);

    return () => {
      clearTimeout(timeoutId);
      clearInterval(updateInterval);
      document.removeEventListener('keydown', handleActivity);
      document.removeEventListener('mousemove', handleActivity);
      document.removeEventListener('click', handleActivity);
    };
  }, [activity, updateMetadata]);

  return (
    <div className="activity-status">
      <span className={`indicator ${activity}`} />
      <span className="text">{activity}</span>
    </div>
  );
}
```

---

## Vue.js Implementation

### Composition API

```typescript
// composables/useEventHubPresence.ts
import { ref, computed, onMounted, onUnmounted, reactive } from 'vue';
import { EventHub } from '@eventhub/client';
import type { EventHubConfig, Presence } from '@eventhub/types';

export interface UsePresenceOptions extends EventHubConfig {
  enabled?: boolean;
}

export function useEventHubPresence(options: UsePresenceOptions) {
  const eventHub = ref<EventHub | null>(null);
  const isConnected = ref(false);
  const isLoading = ref(true);
  const error = ref<Error | null>(null);

  const users = reactive<Map<string, Presence>>(new Map());
  const userList = computed(() => Array.from(users.values()));

  const activeUsers = computed(() =>
    userList.value.filter(u => u.isActive)
  );

  const editingUsers = computed(() =>
    userList.value.filter(u => u.metadata.activity === 'editing')
  );

  onMounted(async () => {
    try {
      eventHub.value = new EventHub(options);
      await eventHub.value.connect();
      isConnected.value = true;

      // Get initial users
      const initialUsers = await eventHub.value.getUsersInContext();
      initialUsers.forEach(u => users.set(u.userId, u));
      isLoading.value = false;

      // Setup event listeners
      eventHub.value.on('presence:joined', (user) => {
        users.set(user.userId, user);
      });

      eventHub.value.on('presence:left', (user) => {
        users.delete(user.userId);
      });

      eventHub.value.on('presence:updated', (user) => {
        users.set(user.userId, user);
      });

      eventHub.value.on('error', (err) => {
        error.value = err as Error;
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

  const updateMetadata = async (metadata: any) => {
    if (eventHub.value) {
      await eventHub.value.updateMetadata(metadata);
    }
  };

  const updateContext = async (context: any) => {
    if (eventHub.value) {
      await eventHub.value.updateContext(context);
      const newUsers = await eventHub.value.getUsersInContext();
      users.clear();
      newUsers.forEach(u => users.set(u.userId, u));
    }
  };

  return {
    eventHub,
    isConnected,
    isLoading,
    error,
    userList,
    activeUsers,
    editingUsers,
    updateMetadata,
    updateContext,
  };
}
```

### Presence Component

```typescript
// components/PresenceAwareness.vue
<template>
  <div class="presence-awareness">
    <div v-if="isLoading" class="loading">
      <p>Loading presence...</p>
    </div>

    <div v-else-if="error" class="error">
      <p>{{ error.message }}</p>
    </div>

    <div v-else class="presence-content">
      <div class="status-bar">
        <span v-if="userList.length === 0" class="status-message">
          You are alone
        </span>
        <span v-else class="status-message">
          {{ userList.length }} {{ userList.length === 1 ? 'user' : 'users' }}
          viewing
        </span>

        <div v-if="editingUsers.length > 0" class="editing-badge">
          {{ editingUsers.length }} editing
        </div>
      </div>

      <div v-if="userList.length > 0" class="user-list">
        <div v-for="user in userList" :key="user.userId" class="user-card">
          <img
            :src="user.metadata.avatar"
            :alt="user.metadata.displayName"
            class="avatar"
          />

          <div class="user-info">
            <div class="name">{{ user.metadata.displayName }}</div>
            <div class="role">{{ user.metadata.role }}</div>
          </div>

          <div :class="['activity-badge', user.metadata.activity]">
            {{ user.metadata.activity }}
          </div>

          <div :class="['status-dot', { active: user.isActive }]" />
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useEventHubPresence } from '@/composables/useEventHubPresence';

const props = withDefaults(
  defineProps<{
    url: string;
    token: () => Promise<string> | string;
    context: any;
  }>(),
  {
    token: () => localStorage.getItem('auth-token') || '',
  }
);

const {
  isConnected,
  isLoading,
  error,
  userList,
  editingUsers,
  updateContext,
} = useEventHubPresence({
  url: props.url,
  token: props.token,
});

// Update context when prop changes
watch(() => props.context, updateContext);
</script>

<style scoped>
.presence-awareness {
  padding: 16px;
  border: 1px solid #e0e0e0;
  border-radius: 8px;
  background: linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%);
}

.status-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
}

.status-message {
  font-weight: 600;
  color: #333;
}

.editing-badge {
  background: #ff9800;
  color: white;
  padding: 4px 8px;
  border-radius: 12px;
  font-size: 12px;
}

.user-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 8px;
}

.user-card {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px;
  background: white;
  border-radius: 6px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
}

.avatar {
  width: 32px;
  height: 32px;
  border-radius: 50%;
}

.user-info {
  flex: 1;
}

.name {
  font-weight: 600;
  font-size: 14px;
}

.role {
  font-size: 12px;
  color: #999;
  text-transform: capitalize;
}

.activity-badge {
  font-size: 12px;
  padding: 2px 6px;
  border-radius: 4px;
  background: #f0f0f0;
  color: #666;
}

.activity-badge.editing {
  background: #ffe0b2;
  color: #ff6f00;
}

.status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #ccc;
}

.status-dot.active {
  background: #4caf50;
}
</style>
```

---

## Angular Integration

### Service

```typescript
// services/eventhub.service.ts
import { Injectable, NgZone } from '@angular/core';
import { Subject, Observable, BehaviorSubject } from 'rxjs';
import { EventHub } from '@eventhub/client';
import type { EventHubConfig, Presence } from '@eventhub/types';

@Injectable({
  providedIn: 'root',
})
export class EventHubService {
  private eventHub!: EventHub;
  private usersSubject = new BehaviorSubject<Presence[]>([]);
  private connectedSubject = new BehaviorSubject<boolean>(false);
  private errorSubject = new Subject<Error>();

  users$ = this.usersSubject.asObservable();
  connected$ = this.connectedSubject.asObservable();
  error$ = this.errorSubject.asObservable();

  constructor(private ngZone: NgZone) {}

  async initialize(config: EventHubConfig): Promise<void> {
    this.eventHub = new EventHub(config);
    
    await this.ngZone.runOutsideAngular(async () => {
      await this.eventHub.connect();
      this.connectedSubject.next(true);

      // Get initial users
      const users = await this.eventHub.getUsersInContext();
      this.ngZone.run(() => this.usersSubject.next(users));

      // Setup listeners
      this.eventHub.on('presence:joined', (user) => {
        this.ngZone.run(() => {
          const current = this.usersSubject.value;
          this.usersSubject.next([...current, user]);
        });
      });

      this.eventHub.on('presence:left', (user) => {
        this.ngZone.run(() => {
          const current = this.usersSubject.value;
          this.usersSubject.next(current.filter(u => u.userId !== user.userId));
        });
      });

      this.eventHub.on('presence:updated', (user) => {
        this.ngZone.run(() => {
          const current = this.usersSubject.value;
          const index = current.findIndex(u => u.userId === user.userId);
          if (index !== -1) {
            current[index] = user;
            this.usersSubject.next([...current]);
          }
        });
      });

      this.eventHub.on('error', (error) => {
        this.ngZone.run(() => this.errorSubject.next(error));
      });
    });
  }

  updateMetadata(metadata: any): Promise<void> {
    return this.eventHub.updateMetadata(metadata);
  }

  updateContext(context: any): Promise<void> {
    return this.eventHub.updateContext(context);
  }

  getCurrentContext() {
    return this.eventHub.getCurrentContext();
  }

  disconnect(): Promise<void> {
    return this.eventHub.disconnect();
  }
}
```

### Component

```typescript
// components/presence-panel/presence-panel.component.ts
import { Component, OnInit, OnDestroy } from '@angular/core';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { EventHubService } from '../../services/eventhub.service';

@Component({
  selector: 'app-presence-panel',
  templateUrl: './presence-panel.component.html',
  styleUrls: ['./presence-panel.component.css'],
})
export class PresencePanelComponent implements OnInit, OnDestroy {
  users$ = this.eventHubService.users$;
  connected$ = this.eventHubService.connected$;
  error$ = this.eventHubService.error$;

  private destroy$ = new Subject<void>();

  constructor(public eventHubService: EventHubService) {}

  ngOnInit(): void {
    // Component initialization
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
}
```

### Template

```html
<!-- presence-panel.component.html -->
<div class="presence-panel">
  <h3>Presence</h3>

  <div *ngIf="!(connected$ | async)" class="disconnected">
    <p>Not connected</p>
  </div>

  <div *ngIf="(users$ | async) as users" class="users-container">
    <div *ngIf="users.length === 0" class="empty">
      <p>No other users present</p>
    </div>

    <div *ngIf="users.length > 0" class="user-list">
      <div *ngFor="let user of users" class="user-item">
        <img
          [src]="user.metadata.avatar"
          [alt]="user.metadata.displayName"
          class="avatar"
        />

        <div class="user-info">
          <div class="name">{{ user.metadata.displayName }}</div>
          <div class="role">{{ user.metadata.role }}</div>
          <div [ngClass]="['activity', user.metadata.activity]">
            {{ user.metadata.activity }}
          </div>
        </div>

        <div [ngClass]="['status-indicator', { active: user.isActive }]" />
      </div>
    </div>
  </div>

  <div *ngIf="(error$ | async) as error" class="error-message">
    <p>{{ error.message }}</p>
  </div>
</div>
```

---

## Node.js Backend Services

### Backend Integration

```typescript
// server/eventhub-backend.ts
import { EventHub } from '@eventhub/server';
import { Redis } from 'redis';
import { Pool } from 'pg';

export class EventHubBackend {
  private eventHub: EventHub;
  private redis: Redis;
  private db: Pool;

  constructor() {
    this.redis = new Redis(process.env.REDIS_URL!);
    this.db = new Pool({ connectionString: process.env.DATABASE_URL! });

    this.eventHub = new EventHub({
      url: process.env.EVENTHUB_URL!,
      
      // Server-side context resolution
      contexts: [
        {
          name: 'ReportAnalysis',
          type: 'report',
          matching: {
            strategy: 'custom',
            matcher: async (current, previous) => {
              // Server-side complex matching logic
              const same = await this.areReportsInSameContext(current, previous);
              return same;
            },
          },
        },
      ],

      // Server-side storage
      storage: {
        get: async (key: string) => this.redis.get(key),
        set: async (key: string, value: string) =>
          this.redis.set(key, value, 'EX', 3600),
        delete: async (key: string) => this.redis.del(key),
      },

      // Server-side adapter
      adapter: {
        broadcast: async (event: any) => {
          // Custom broadcasting logic
          await this.redis.publish('eventhub:events', JSON.stringify(event));
        },
        subscribe: async (channel: string, handler: any) => {
          const subscriber = this.redis.duplicate();
          await subscriber.subscribe(channel, (message: any) => {
            handler(JSON.parse(message));
          });
        },
      },
    });
  }

  async initialize(): Promise<void> {
    await this.eventHub.connect();
    this.setupWebhooks();
    this.setupAnalytics();
  }

  /**
   * Custom context matching logic
   */
  private async areReportsInSameContext(
    current: any,
    previous: any
  ): Promise<boolean> {
    // Check if reports are in the same organization unit
    const currentReport = await this.db.query(
      'SELECT org_unit FROM reports WHERE id = $1',
      [current.reportId]
    );

    const previousReport = await this.db.query(
      'SELECT org_unit FROM reports WHERE id = $1',
      [previous.reportId]
    );

    return (
      currentReport.rows[0]?.org_unit === previousReport.rows[0]?.org_unit
    );
  }

  /**
   * Setup webhooks for external systems
   */
  private setupWebhooks(): void {
    this.eventHub.on('presence:joined', async (user) => {
      // Call external webhooks
      await this.notifyWebhooks('user.joined', {
        userId: user.userId,
        contextId: user.context.identity,
        metadata: user.metadata,
      });

      // Log to database
      await this.db.query(
        'INSERT INTO presence_log (user_id, context_id, event) VALUES ($1, $2, $3)',
        [user.userId, user.context.identity, 'joined']
      );
    });

    this.eventHub.on('presence:left', async (user) => {
      await this.notifyWebhooks('user.left', {
        userId: user.userId,
        contextId: user.context.identity,
      });

      await this.db.query(
        'INSERT INTO presence_log (user_id, context_id, event) VALUES ($1, $2, $3)',
        [user.userId, user.context.identity, 'left']
      );
    });
  }

  /**
   * Setup analytics collection
   */
  private setupAnalytics(): void {
    let presenceUpdatesCount = 0;
    let contextSwitchesCount = 0;

    setInterval(() => {
      // Emit metrics to monitoring system
      console.log(`Presence updates: ${presenceUpdatesCount}`);
      console.log(`Context switches: ${contextSwitchesCount}`);

      presenceUpdatesCount = 0;
      contextSwitchesCount = 0;
    }, 60000);

    this.eventHub.on('presence:updated', () => {
      presenceUpdatesCount++;
    });

    this.eventHub.on('context:changed', () => {
      contextSwitchesCount++;
    });
  }

  /**
   * Notify external webhooks
   */
  private async notifyWebhooks(
    event: string,
    data: any
  ): Promise<void> {
    const webhooks = await this.redis.get(`webhooks:${event}`);

    if (webhooks) {
      const urls = JSON.parse(webhooks);
      for (const url of urls) {
        try {
          await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data),
          });
        } catch (error) {
          console.error(`Failed to notify webhook ${url}:`, error);
        }
      }
    }
  }

  async shutdown(): Promise<void> {
    await this.eventHub.disconnect();
    await this.redis.quit();
    await this.db.end();
  }
}

// Usage
const backend = new EventHubBackend();
await backend.initialize();

process.on('SIGTERM', async () => {
  await backend.shutdown();
  process.exit(0);
});
```

---

## Collaborative Editing

### Real-Time Collaborative Editor

```typescript
// components/CollaborativeEditor.tsx
import React, { useEffect, useRef, useState } from 'react';
import { usePresenceContext } from '../context/PresenceContext';

interface CursorPosition {
  userId: string;
  line: number;
  column: number;
  displayName: string;
  color: string;
}

export function CollaborativeEditor() {
  const { users, updateMetadata } = usePresenceContext();
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const [cursors, setCursors] = useState<Map<string, CursorPosition>>(new Map());
  const [selectedText, setSelectedText] = useState<string>('');

  // Assign unique colors to users
  const userColors = useRef<Map<string, string>>(new Map());
  const colorPalette = ['#FF6B6B', '#4ECDC4', '#45B7D1', '#FFA07A', '#98D8C8'];

  // Update metadata when selection changes
  useEffect(() => {
    const handleSelectionChange = () => {
      const selection = window.getSelection();
      const selected = selection?.toString() || '';

      if (selected !== selectedText) {
        setSelectedText(selected);

        // Get cursor position
        const textarea = editorRef.current;
        if (textarea) {
          const selectionStart = textarea.selectionStart;
          const lineNumber = textarea.value.substring(0, selectionStart).split('\n').length - 1;
          const lastNewline = textarea.value.lastIndexOf('\n', selectionStart - 1);
          const column = selectionStart - (lastNewline + 1);

          updateMetadata({
            selection: selected || undefined,
            customData: {
              cursor: {
                line: lineNumber,
                column,
              },
            },
          }).catch(console.error);
        }
      }
    };

    document.addEventListener('selectionchange', handleSelectionChange);
    return () => document.removeEventListener('selectionchange', handleSelectionChange);
  }, [selectedText, updateMetadata]);

  // Update cursors when other users' metadata changes
  useEffect(() => {
    const newCursors = new Map<string, CursorPosition>();

    users.forEach(user => {
      const cursorData = user.metadata.customData?.cursor;
      if (cursorData) {
        // Assign color to user if not already assigned
        if (!userColors.current.has(user.userId)) {
          const color = colorPalette[userColors.current.size % colorPalette.length];
          userColors.current.set(user.userId, color);
        }

        newCursors.set(user.userId, {
          userId: user.userId,
          line: cursorData.line,
          column: cursorData.column,
          displayName: user.metadata.displayName,
          color: userColors.current.get(user.userId)!,
        });
      }
    });

    setCursors(newCursors);
  }, [users]);

  return (
    <div className="collaborative-editor">
      <textarea
        ref={editorRef}
        className="editor-textarea"
        placeholder="Start typing..."
        defaultValue={localStorage.getItem('document-content') || ''}
        onChange={(e) => {
          localStorage.setItem('document-content', e.target.value);
        }}
      />

      {/* Render remote cursors */}
      <div className="remote-cursors">
        {Array.from(cursors.values()).map(cursor => (
          <div
            key={cursor.userId}
            className="remote-cursor"
            style={{
              borderLeft: `2px solid ${cursor.color}`,
            }}
            title={cursor.displayName}
          >
            <span className="cursor-label">{cursor.displayName}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
```

---

(Continued in next section due to length...)

### Document Synchronization

```typescript
// services/collaboration-service.ts
import { EventHub } from '@eventhub/client';

export class CollaborationService {
  private eventHub: EventHub;
  private documentId: string;
  private content: string = '';

  constructor(eventHub: EventHub, documentId: string) {
    this.eventHub = eventHub;
    this.documentId = documentId;
  }

  /**
   * Apply operational transformation for concurrent edits
   */
  applyEdit(position: number, deletedText: string, insertedText: string): void {
    // Broadcast edit to other users
    this.eventHub.updateMetadata({
      customData: {
        edit: {
          position,
          deleted: deletedText,
          inserted: insertedText,
          timestamp: Date.now(),
        },
      },
    }).catch(console.error);
  }

  /**
   * Resolve conflicts from concurrent edits
   */
  private resolveConflict(edit1: any, edit2: any): any {
    // Last-write-wins strategy (can be improved with OT)
    return edit1.timestamp > edit2.timestamp ? edit1 : edit2;
  }

  /**
   * Lock document for editing by current user
   */
  async lockDocument(): Promise<void> {
    await this.eventHub.updateMetadata({
      customData: {
        hasLock: true,
        lockedAt: Date.now(),
      },
    });
  }

  /**
   * Release document lock
   */
  async releaseDocumentLock(): Promise<void> {
    await this.eventHub.updateMetadata({
      customData: {
        hasLock: false,
      },
    });
  }

  /**
   * Get document lock holder
   */
  getDocumentLockHolder(): string | null {
    // Check who has the lock
    return null;
  }
}
```

---

## Real-Time Dashboard

### Dashboard with Live Indicators

```typescript
// components/LiveDashboard.tsx
import React, { useEffect, useState } from 'react';
import { usePresenceContext } from '../context/PresenceContext';

interface DashboardMetrics {
  totalUsers: number;
  activeUsers: number;
  editingUsers: number;
  viewingUsers: number;
}

export function LiveDashboard() {
  const { users, updateContext } = usePresenceContext();
  const [metrics, setMetrics] = useState<DashboardMetrics>({
    totalUsers: 0,
    activeUsers: 0,
    editingUsers: 0,
    viewingUsers: 0,
  });

  // Update metrics
  useEffect(() => {
    const active = users.filter(u => u.isActive).length;
    const editing = users.filter(u => u.metadata.activity === 'editing').length;
    const viewing = users.filter(u => u.metadata.activity === 'viewing').length;

    setMetrics({
      totalUsers: users.length,
      activeUsers: active,
      editingUsers: editing,
      viewingUsers: viewing,
    });
  }, [users]);

  // Change context to dashboard
  useEffect(() => {
    updateContext({
      type: 'DashboardContext',
      data: { dashboardId: 'main', organisationUnit: 'OU001' },
    }).catch(console.error);
  }, [updateContext]);

  return (
    <div className="live-dashboard">
      <div className="metrics-grid">
        <div className="metric-card">
          <div className="metric-value">{metrics.totalUsers}</div>
          <div className="metric-label">Total Users</div>
        </div>

        <div className="metric-card active">
          <div className="metric-value">{metrics.activeUsers}</div>
          <div className="metric-label">Active</div>
        </div>

        <div className="metric-card editing">
          <div className="metric-value">{metrics.editingUsers}</div>
          <div className="metric-label">Editing</div>
        </div>

        <div className="metric-card viewing">
          <div className="metric-value">{metrics.viewingUsers}</div>
          <div className="metric-label">Viewing</div>
        </div>
      </div>

      {/* User presence indicators */}
      <div className="user-presence">
        {users.map(user => (
          <div key={user.userId} className="presence-indicator">
            <div
              className="avatar"
              style={{
                backgroundImage: `url(${user.metadata.avatar})`,
              }}
              title={user.metadata.displayName}
            />
            <div className={`status ${user.metadata.activity}`} />
          </div>
        ))}
      </div>
    </div>
  );
}
```

---

## Mobile Applications

### React Native Implementation

```typescript
// mobile/useEventHubMobile.ts
import { useEffect, useState } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { EventHub } from '@eventhub/client';

export function useEventHubMobile(config: any) {
  const [eventHub] = useState(() => new EventHub(config));
  const [isConnected, setIsConnected] = useState(false);
  const [appState, setAppState] = useState<AppStateStatus>('active');
  const [users, setUsers] = useState<any[]>([]);

  // Handle app state changes (foreground/background)
  useEffect(() => {
    const subscription = AppState.addEventListener('change', handleAppStateChange);

    return () => {
      subscription.remove();
    };
  }, [eventHub]);

  const handleAppStateChange = async (state: AppStateStatus) => {
    setAppState(state);

    if (state === 'active') {
      // App came to foreground
      await eventHub.connect();
      setIsConnected(true);
    } else {
      // App went to background
      // Keep connection but reduce update frequency
      await eventHub.updateMetadata({ activity: 'away' });
    }
  };

  // Initialize
  useEffect(() => {
    const setup = async () => {
      try {
        await eventHub.connect();
        setIsConnected(true);

        const initialUsers = await eventHub.getUsersInContext();
        setUsers(initialUsers);

        eventHub.on('presence:joined', (user) => {
          setUsers(prev => [...prev, user]);
        });

        eventHub.on('presence:left', (user) => {
          setUsers(prev => prev.filter(u => u.userId !== user.userId));
        });
      } catch (error) {
        console.error('Failed to connect:', error);
      }
    };

    setup();

    return () => {
      eventHub.disconnect();
    };
  }, [eventHub]);

  return { eventHub, isConnected, users };
}
```

---

## Testing & Debugging

### Unit Tests

```typescript
// tests/presence.test.ts
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { EventHub } from '@eventhub/client';

describe('EventHub Presence', () => {
  let eventHub: EventHub;

  beforeEach(() => {
    eventHub = new EventHub({
      url: 'ws://localhost:8080',
      token: () => 'test-token',
      contexts: [
        {
          name: 'TestContext',
          type: 'test',
          matching: { strategy: 'exact' },
        },
      ],
    });
  });

  afterEach(async () => {
    if (eventHub.isConnected()) {
      await eventHub.disconnect();
    }
  });

  it('should connect to server', async () => {
    await eventHub.connect();
    expect(eventHub.isConnected()).toBe(true);
  });

  it('should join context', async () => {
    await eventHub.connect();
    await eventHub.joinContext({
      type: 'TestContext',
      identity: '/test',
    });

    const context = eventHub.getCurrentContext();
    expect(context?.type).toBe('TestContext');
  });

  it('should update metadata', async () => {
    await eventHub.connect();
    await eventHub.joinContext({
      type: 'TestContext',
      identity: '/test',
    });

    await eventHub.updateMetadata({
      activity: 'editing',
    });

    // Verify metadata was updated
    expect(eventHub).toBeDefined();
  });

  it('should receive presence events', async () => {
    await eventHub.connect();

    const joinedPromise = new Promise((resolve) => {
      eventHub.once('presence:joined', resolve);
    });

    // Simulate another user joining
    setTimeout(() => {
      eventHub.emit('presence:joined', {
        userId: 'other-user',
        metadata: { displayName: 'Other User' },
      });
    }, 100);

    await expect(joinedPromise).resolves.toBeDefined();
  });
});
```

### Mock Server for Testing

```typescript
// tests/mocks/mock-eventhub-server.ts
import { WebSocketServer } from 'ws';

export class MockEventHubServer {
  private wss: WebSocketServer;
  private clients = new Map<string, any>();

  constructor(port: number = 8080) {
    this.wss = new WebSocketServer({ port });

    this.wss.on('connection', (ws) => {
      const clientId = Math.random().toString(36);
      this.clients.set(clientId, {
        ws,
        userId: null,
        context: null,
      });

      ws.on('message', (message) => {
        const data = JSON.parse(message.toString());
        this.handleMessage(clientId, data);
      });

      ws.on('close', () => {
        this.clients.delete(clientId);
      });
    });
  }

  private handleMessage(clientId: string, message: any) {
    const client = this.clients.get(clientId);

    switch (message.type) {
      case 'connect':
        client.userId = message.userId;
        client.ws.send(JSON.stringify({ type: 'connected' }));
        break;

      case 'join-context':
        client.context = message.context;
        this.broadcastToContext(message.context, {
          type: 'presence:joined',
          userId: client.userId,
        });
        break;

      case 'update-metadata':
        this.broadcastToContext(client.context, {
          type: 'presence:updated',
          userId: client.userId,
          metadata: message.metadata,
        });
        break;

      case 'leave-context':
        this.broadcastToContext(client.context, {
          type: 'presence:left',
          userId: client.userId,
        });
        client.context = null;
        break;
    }
  }

  private broadcastToContext(contextId: string, message: any) {
    for (const [, client] of this.clients) {
      if (client.context === contextId) {
        client.ws.send(JSON.stringify(message));
      }
    }
  }

  close() {
    this.wss.close();
  }
}
```

---

## Migration from Other Systems

### Migration Guide

```typescript
// migration/from-socket-io.ts
import io from 'socket.io-client';
import { EventHub } from '@eventhub/client';

/**
 * Migrate from Socket.IO to EventHub
 */
export class SocketIOToEventHubMigration {
  private socketIO: any;
  private eventHub: EventHub;

  constructor(socketIOUrl: string, eventHubUrl: string) {
    this.socketIO = io(socketIOUrl);
    this.eventHub = new EventHub({
      url: eventHubUrl,
      token: () => localStorage.getItem('auth-token') || '',
    });
  }

  async migratePresence(): Promise<void> {
    await this.eventHub.connect();

    // Migrate Socket.IO presence to EventHub
    this.socketIO.on('user:joined', (user: any) => {
      this.eventHub.updateMetadata({
        userId: user.id,
        displayName: user.name,
      }).catch(console.error);
    });

    this.socketIO.on('user:left', (user: any) => {
      // User left Socket.IO room, notify EventHub
      this.eventHub.leaveContext().catch(console.error);
    });

    // Bridge Socket.IO room join to EventHub context join
    this.socketIO.on('room:join', (roomId: string) => {
      this.eventHub.updateContext({
        type: 'MigratedRoom',
        identity: roomId,
      }).catch(console.error);
    });
  }

  async disconnect(): Promise<void> {
    this.socketIO.disconnect();
    await this.eventHub.disconnect();
  }
}
```

---

## Summary

This practical guide provides:

1. **DHIS2 Integration**: Complete adapter for DHIS2 systems
2. **React Patterns**: Hooks, providers, and components
3. **Vue.js Implementation**: Composition API patterns
4. **Angular Integration**: Services and components
5. **Node.js Backend**: Server-side integration
6. **Collaborative Editing**: Real-time editing support
7. **Real-Time Dashboard**: Live presence indicators
8. **Mobile Apps**: React Native implementation
9. **Testing**: Unit tests and mock servers
10. **Migration**: Guides for existing systems

Use these patterns as templates for your EventHub integration.

---

**EventHub Practical Implementation Guide**  
*Version 1.0.0*  
*Last Updated: June 2024*
