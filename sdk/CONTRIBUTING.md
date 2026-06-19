# Contributing to EventHub SDK

EventHub is a **global public good**. We welcome contributions!

## Philosophy

EventHub exists to make event-driven architecture accessible to everyone, everywhere.

- No corporate backing
- No vendor lock-in
- No gatekeeping
- Community-owned
- Freely available

## Getting Started

### 1. Fork & Clone

```bash
git clone https://github.com/yourusername/eventhub-sdk.git
cd eventhub-sdk
```

### 2. Install Dependencies

```bash
npm install
# or
pnpm install
```

### 3. Run Tests

```bash
npm test
```

### 4. Start Developing

The project uses:
- **TypeScript 5.3+** - Strict mode, zero implicit `any`
- **Vitest** - Testing framework
- **pnpm** - Package manager
- **ESLint** - Code quality
- **Prettier** - Code formatting

## Code Style

### TypeScript Guidelines

```typescript
// ✅ Good
export interface EventHub {
  publish<T>(type: string, payload: T): Promise<UUID>;
}

// ❌ Bad (implicit any)
export interface EventHub {
  publish(type: string, payload: any): Promise<any>;
}
```

Rules:
- **Strict mode**: All TypeScript strict options enabled
- **No implicit `any`**: ESLint enforces this
- **JSDoc comments**: Document all public APIs
- **Functional style**: Prefer pure functions
- **Const assertions**: Use `as const` for immutability

### File Naming

- `core.ts` - Core types
- `hub.ts` - Main implementation
- `router.ts` - Event routing
- `plugin.ts` - Plugin system
- `transports/` - Transport implementations
- `plugins/` - Plugin implementations
- `*.test.ts` - Test files

### Formatting

```bash
# Format code
npm run format

# Check formatting
npm run format:check
```

Configuration in `.prettierrc.json`:
- 2-space indentation
- Single quotes
- 100-character line width
- Trailing commas

## Testing

### Run Tests

```bash
# Run all tests
npm test

# Run specific test
npm test core.test.ts

# Watch mode
npm test -- --watch

# Coverage
npm test -- --coverage
```

### Test Structure

```typescript
describe('EventHub', () => {
  it('should publish events', async () => {
    const hub = createHub({ transport: memoryTransport() });
    const id = await hub.publish('user.created', { id: '123' });
    expect(id).toBeDefined();
  });

  it('should subscribe to patterns', async () => {
    const hub = createHub({ transport: memoryTransport() });
    const handler = vi.fn();

    await hub.subscribe('user.*', handler);
    await hub.publish('user.created', { id: '123' });

    expect(handler).toHaveBeenCalled();
  });
});
```

### Coverage Target

- **Core**: >90% coverage
- **Transports**: >85% coverage
- **Plugins**: >80% coverage

## Adding Features

### New Transport

1. Create `src/transports/mytransport.ts`
2. Implement `EventTransport` interface
3. Add factory function: `export function myTransport(config): EventTransport`
4. Create `tests/transports.test.ts` tests
5. Update `README.md` with example
6. Add to `src/index.ts` exports

Example:

```typescript
// src/transports/mytransport.ts
import { EventTransport, EventEnvelope, DeliveryResult } from '../core';

export interface MyTransportConfig {
  endpoint: string;
}

class MyTransport implements EventTransport {
  constructor(private config: MyTransportConfig) {}

  async send<T>(event: EventEnvelope<T>): Promise<DeliveryResult> {
    // Implementation
    return { success: true, duration: 10, attemptedAt: new Date() };
  }

  async receive(handler) {
    // Implementation
  }

  async shutdown() {
    // Cleanup
  }
}

export function myTransport(config: MyTransportConfig): EventTransport {
  return new MyTransport(config);
}
```

### New Plugin

1. Create `src/plugins/myplugin.ts`
2. Implement `EventPlugin` interface
3. Add to built-in plugins in `core.ts`
4. Create `tests/plugins.test.ts` tests
5. Update `README.md` with example

Example:

```typescript
// src/plugins/myplugin.ts
import { EventPlugin, PluginContext } from '../core';

export interface MyPluginOptions {
  setting: string;
}

export function myPlugin(options?: MyPluginOptions): EventPlugin {
  return {
    name: 'my-plugin',
    version: '1.0.0',

    async initialize() {
      console.log('Plugin initialized');
    },

    on(hook, handler) {
      if (hook === 'afterPublish') {
        handler(async (context: PluginContext) => {
          console.log(`Published: ${context.event.type}`);
        });
      }
    },

    async shutdown() {
      console.log('Plugin shutdown');
    },
  };
}
```

## Documentation

- Update `README.md` for user-facing changes
- Update `ARCHITECTURE.md` for design changes
- Add code comments for complex logic
- Update examples if API changes

## Commit Messages

Use conventional commits:

```
feat(http): add retry backoff strategy
fix(routing): handle wildcard matching correctly
docs: update API reference
test: add coverage for edge cases
chore: update dependencies
```

Format: `<type>(<scope>): <description>`

## Pull Request Process

1. **Create a branch**: `git checkout -b feature/my-feature`
2. **Make changes**: Follow code style
3. **Add tests**: For all new code
4. **Run tests**: `npm test`
5. **Check formatting**: `npm run format:check`
6. **Lint**: `npm run lint`
7. **Commit**: Use conventional commits
8. **Push**: `git push origin feature/my-feature`
9. **Create PR**: Describe what you changed
10. **Address feedback**: We'll review and discuss
11. **Merge**: When approved!

## Project Structure

```
eventhub-sdk/
├── src/
│   ├── core.ts              Core types (types only!)
│   ├── hub.ts               Main EventHub implementation
│   ├── router.ts            Event routing logic
│   ├── plugin.ts            Plugin system
│   ├── index.ts             Main exports
│   ├── transports/
│   │   ├── http.ts          HTTP transport
│   │   ├── kafka.ts         Kafka transport
│   │   ├── mqtt.ts          MQTT transport
│   │   └── memory.ts        Memory transport
│   ├── plugins/
│   │   ├── logging.ts       Logging plugin
│   │   ├── metrics.ts       Metrics plugin
│   │   ├── retry.ts         Retry plugin
│   │   └── ...
│   └── ...
├── tests/
│   ├── core.test.ts
│   ├── transports.test.ts
│   └── ...
├── package.json
├── tsconfig.json
├── .eslintrc.json
└── .prettierrc.json
```

## Build & Release

### Local Build

```bash
# Build TypeScript
npm run build

# Output in dist/
ls dist/
```

### Version Bumping

We use semantic versioning: `MAJOR.MINOR.PATCH`

- `1.0.0` → `2.0.0` - Breaking changes
- `1.0.0` → `1.1.0` - New features
- `1.0.0` → `1.0.1` - Bug fixes

### Release Process

1. Update version in `package.json`
2. Update `CHANGELOG.md`
3. Commit: `chore: release v1.0.0`
4. Tag: `git tag v1.0.0`
5. Push: `git push origin main --tags`
6. Publish: `npm publish`

## Help & Questions

- 📖 [Documentation](./README.md)
- 🐛 [Issue Tracker](https://github.com/yourusername/eventhub-sdk/issues)
- 💬 [Discussions](https://github.com/yourusername/eventhub-sdk/discussions)

## Code of Conduct

- **Be respectful** to all contributors
- **Be inclusive** - welcome all backgrounds
- **Be constructive** - give helpful feedback
- **Be patient** - review takes time

## License

By contributing, you agree your code is licensed under MIT.

---

**Thank you for contributing to EventHub!** 🙏

Together, we're building a global public good.
