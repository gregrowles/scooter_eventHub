# Contributing

Thank you for considering contributing to Event Platform SDK! We welcome contributions of all kinds.

## Getting Started

### Prerequisites

- Node.js 18+
- pnpm 8+
- Git

### Setup Development Environment

```bash
# Clone repository
git clone https://github.com/eventplatform/sdk.git
cd sdk

# Install dependencies
pnpm install

# Build all packages
pnpm build

# Run tests
pnpm test

# Watch mode for development
pnpm test:watch
```

## Development Workflow

### 1. Create a Branch

```bash
git checkout -b feature/your-feature-name
```

Use descriptive branch names:
- `feature/x` - New feature
- `fix/x` - Bug fix
- `docs/x` - Documentation
- `perf/x` - Performance improvement
- `refactor/x` - Code refactor

### 2. Make Changes

Follow the architecture principles:

**✅ Do**:
- Keep core package free of external dependencies
- Use dependency injection over globals
- Write tests for new features
- Follow TypeScript strict mode
- Use functional composition
- Keep functions pure where possible

**❌ Don't**:
- Import from specific implementations into core
- Use `any` types
- Create circular dependencies
- Commit without tests
- Break existing APIs without discussion

### 3. Write Tests

All new code must have tests:

```typescript
// test/example.test.ts
import { describe, it, expect } from 'vitest';

describe('MyFeature', () => {
  it('should do something', () => {
    // Arrange
    const input = 'test';

    // Act
    const result = process(input);

    // Assert
    expect(result).toBe('processed');
  });
});
```

Run tests:

```bash
pnpm test                  # Run all tests
pnpm test:watch           # Watch mode
pnpm test packages/core   # Test specific package
```

### 4. Commit Changes

Write clear commit messages:

```
feature: add retry plugin

- Implement exponential backoff
- Support jitter for thundering herd
- Add comprehensive tests
- Update documentation
```

Use imperative mood ("add" not "adds" or "added").

### 5. Push & Create PR

```bash
git push origin feature/your-feature-name
```

Then create a Pull Request on GitHub with:
- Clear title: "feat: add retry plugin"
- Description of changes
- Link to any related issues
- Examples if relevant

## Code Style

### TypeScript

```typescript
// ✅ Prefer functional composition
const createHandler = (config: Config) => {
  return async (event: EventEnvelope) => {
    // ...
  };
};

// ❌ Avoid unnecessary classes
class Handler {
  constructor(private config: Config) {}
  async handle(event: EventEnvelope) {}
}
```

### Naming

```typescript
// ✅ Clear, descriptive names
const calculateRetryDelay = (attempt: number): number => {};
const isEventMatchingPattern = (event: string, pattern: string): boolean => {};

// ❌ Abbreviated names
const calcRetryDly = (att: number): number => {};
const match = (e: string, p: string): boolean => {};
```

### Documentation

```typescript
/**
 * Calculate exponential backoff delay for retry.
 *
 * Uses formula: initialDelay * (2 ^ attempt)
 * With optional jitter: delay * (0.5 + Math.random() * 0.5)
 *
 * @param attempt - Retry attempt number (0-indexed)
 * @param initialDelayMs - Starting delay in milliseconds
 * @param maxDelayMs - Maximum delay to apply
 * @param jitterFactor - Jitter multiplier (0.0 to 1.0)
 * @returns Delay in milliseconds
 *
 * @example
 * ```typescript
 * const delay = calculateRetryDelay(2, 1000, 30000, 0.1);
 * // delay = 4000 * (0.9 to 1.1) = 3600 to 4400ms
 * ```
 */
export const calculateRetryDelay = (
  attempt: number,
  initialDelayMs: number,
  maxDelayMs: number,
  jitterFactor: number = 0
): number => {
  const exponential = initialDelayMs * Math.pow(2, attempt);
  const capped = Math.min(exponential, maxDelayMs);
  const jitter = jitterFactor > 0
    ? capped * (1 - jitterFactor + Math.random() * jitterFactor * 2)
    : capped;
  return Math.ceil(jitter);
};
```

### Format Code

```bash
pnpm format          # Format all code
pnpm lint            # Check linting
pnpm type-check      # Check types
```

## Testing Guidelines

### Unit Tests

Test individual functions in isolation:

```typescript
describe('calculateRetryDelay', () => {
  it('should calculate exponential backoff', () => {
    expect(calculateRetryDelay(0, 1000, 30000)).toBe(1000);
    expect(calculateRetryDelay(1, 1000, 30000)).toBe(2000);
    expect(calculateRetryDelay(2, 1000, 30000)).toBe(4000);
    expect(calculateRetryDelay(3, 1000, 30000)).toBe(8000);
  });

  it('should cap at max delay', () => {
    expect(calculateRetryDelay(20, 1000, 30000)).toBe(30000);
  });

  it('should apply jitter', () => {
    const delay = calculateRetryDelay(2, 1000, 30000, 0.1);
    expect(delay).toBeGreaterThan(3600);
    expect(delay).toBeLessThan(4400);
  });
});
```

### Integration Tests

Test multiple components together:

```typescript
describe('EventPlatform with retry plugin', () => {
  it('should retry failed deliveries', async () => {
    const transport = createMockTransport();
    transport.setFailUntilAttempt(2);  // Fail first 2, succeed on 3rd

    const events = createEventPlatform({
      transport,
    });

    events.use(retryPlugin({ maxAttempts: 3 }));

    const result = await events.publish('test.event', { data: 'test' });

    expect(result).toBeDefined();
    expect(transport.attempts).toBe(3);  // Should have retried
  });
});
```

### Performance Tests

Benchmark critical paths:

```typescript
describe('Performance', () => {
  it('should publish event in < 5ms', () => {
    const events = createEventPlatform({ transport });

    const start = performance.now();
    for (let i = 0; i < 1000; i++) {
      events.publish('test.event', { id: i });
    }
    const duration = (performance.now() - start) / 1000;

    expect(duration).toBeLessThan(5);
  });
});
```

### Security Tests

Test for vulnerabilities:

```typescript
describe('Security', () => {
  it('should reject invalid signatures', async () => {
    const secret = 'secret-123';
    const payload = '{"data": "test"}';
    const validSig = signPayload(payload, secret);
    const invalidSig = 'invalid-signature';

    expect(verifySignature(payload, validSig, secret)).toBe(true);
    expect(verifySignature(payload, invalidSig, secret)).toBe(false);
  });

  it('should reject old timestamps', async () => {
    const oldTimestamp = new Date(Date.now() - 10 * 60 * 1000);  // 10 min ago
    expect(isTimestampValid(oldTimestamp, 5 * 60 * 1000)).toBe(false);
  });
});
```

## Documentation

### Code Comments

```typescript
// ✅ Good: Explains why, not what
// We use UUID v4 for distributed uniqueness across services
const id = generateUUID();

// ❌ Bad: Explains obvious code
// Create a variable called id
const id = generateUUID();
```

### API Documentation

Document public APIs with JSDoc:

```typescript
/**
 * Main event platform API.
 *
 * Provides pub/sub capabilities with plugin system,
 * multiple transport support, and comprehensive observability.
 *
 * @example
 * ```typescript
 * const events = createEventPlatform({
 *   transport: httpTransport(),
 * });
 * await events.publish('user.created', payload);
 * ```
 *
 * @see {@link EventPlatformConfig} for configuration options
 * @see {@link EventEnvelope} for event structure
 */
export interface EventPlatform {
  /**
   * Publish an event to the platform.
   *
   * @param type - Event type in namespace notation (e.g., "user.created")
   * @param payload - Event payload (will be strongly typed)
   * @param options - Publication options (source, timestamp, etc.)
   * @returns Event ID for tracking
   * @throws {ValidationError} if payload doesn't match schema
   *
   * @example
   * ```typescript
   * const eventId = await events.publish('user.created', {
   *   id: '123',
   *   email: 'user@example.com',
   * });
   * ```
   */
  publish<T>(
    type: string,
    payload: T,
    options?: PublishOptions
  ): Promise<UUID>;
}
```

### README Updates

When adding features, update relevant READMEs:
- `packages/*/README.md` - Package-specific
- Root `README.md` - Major features
- `docs/` - Detailed guides

## Architecture Decisions

For architectural changes:

1. **Create an ADR** (Architecture Decision Record) in `docs/architecture/`
2. **Follow the template**:
   - Problem
   - Constraints
   - Alternatives
   - Trade-offs
   - Decision
   - Consequences

3. **Discuss in issue/PR** before implementing large changes

## Release Process

(Handled by maintainers)

```bash
# Update version
pnpm version <major|minor|patch>

# Generate changelog
pnpm changelog

# Publish
pnpm publish
```

## Getting Help

- 📖 **Documentation**: See `docs/` directory
- 💬 **Discussions**: GitHub Discussions
- 🐛 **Bugs**: GitHub Issues
- 📧 **Email**: support@eventplatform.dev

## Code of Conduct

Be respectful and inclusive. We don't tolerate harassment of any kind.

## License

By contributing, you agree your code will be licensed under MIT.

## Recognition

All contributors will be:
- Added to CONTRIBUTORS.md
- Recognized in release notes
- Listed on website

Thank you for contributing! 🙏
