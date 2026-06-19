# Security Policy

## Overview

The Event Platform SDK is designed with security as a first-class concern. This document outlines the security features, best practices, and vulnerability reporting process.

## Security Features

### 1. HMAC-SHA256 Signature Validation

Every webhook delivery is cryptographically signed using HMAC-SHA256:

```typescript
// Signing (SDK does this automatically)
const signature = createHmac('sha256', secret)
  .update(payload)
  .digest('hex');

// Verification (signature plugin)
const isValid = verifyHmac(payload, signature, secret);
```

**Implementation**:
- Uses Node.js built-in `crypto` module
- SHA256 is cryptographically secure
- Signature included in `X-Event-Signature-SHA256` header
- Supports v1 versioning for future algorithm changes

**Best Practice**:
```typescript
// Use strong secrets (32+ characters)
const secret = process.env.WEBHOOK_SECRET;  // "at-least-32-random-characters"

// Verify signature on every webhook
const isValid = await verifySignature(request, secret);
if (!isValid) {
  throw new UnauthorizedError('Invalid signature');
}
```

### 2. Timestamp Validation

Prevents replay attacks by validating webhook age:

```typescript
/**
 * Check if timestamp is within acceptable window.
 *
 * @param timestamp - Timestamp from webhook header
 * @param window - Accept window in milliseconds (default: 5 minutes)
 * @returns true if timestamp is recent
 */
function isTimestampValid(
  timestamp: Date,
  window: number = 5 * 60 * 1000
): boolean {
  const age = Date.now() - timestamp.getTime();
  return age >= 0 && age <= window;
}
```

**Implementation**:
- Header: `X-Event-Timestamp: 1687274400`
- Included in signature calculation
- Default 5-minute window (configurable)
- Handles clock skew gracefully

**Best Practice**:
```typescript
// Reject old webhooks
if (!isTimestampValid(event.timestamp)) {
  throw new Error('Webhook too old, possible replay attack');
}
```

### 3. Secret Rotation

Support rotating secrets without downtime:

```typescript
const config = {
  currentSecret: 'new-secret-2024',
  previousSecrets: ['old-secret-2024', 'very-old-secret-2024'],
};

// Signature validated against all active secrets
// This enables gradual rollout without downtime
```

**Implementation**:
- Multiple secrets can be active simultaneously
- Signatures valid against any active secret
- Old secrets can be deactivated after rotation period
- Supports 0-downtime secret rotation

**Best Practice**:
```typescript
// 1. Add new secret to previousSecrets
config.previousSecrets.push(newSecret);

// 2. Wait for all clients to update
await waitForDeployment();

// 3. Make it the current secret
config.currentSecret = newSecret;

// 4. After rotation period, remove old secret
config.previousSecrets = [];
```

### 4. Replay Protection

Multiple mechanisms prevent replay attacks:

**Timestamp Validation**:
```typescript
// Webhooks older than 5 minutes are rejected
const age = Date.now() - timestamp.getTime();
if (age > 5 * 60 * 1000) {
  throw new Error('Webhook too old');
}
```

**Nonce Validation** (optional):
```typescript
// Each webhook includes a unique nonce
const nonce = event.metadata.nonce;
const seen = await cache.get(`nonce:${nonce}`);
if (seen) {
  throw new Error('Webhook already processed');
}
await cache.set(`nonce:${nonce}`, true, { ttl: 24 * 60 * 60 }); // 24h
```

**Idempotency Keys**:
```typescript
// Use database to track processed events
const deliveryKey = `${eventId}:${subscriberId}`;
const alreadyProcessed = await db.get(deliveryKey);
if (alreadyProcessed) {
  return 'Event already delivered';
}
await db.set(deliveryKey, true);
```

### 5. IP Allow Lists

Optional additional security layer:

```typescript
const config = {
  allowedIps: [
    '192.168.1.0/24',      // CIDR notation
    '10.0.0.1',            // Single IP
    '2001:db8::/32',       // IPv6
  ],
};

// Verify source IP before processing
if (!isIpAllowed(request.ip, config.allowedIps)) {
  throw new ForbiddenError('IP not allowed');
}
```

**Implementation**:
- CIDR notation support
- IPv4 and IPv6
- Respects X-Forwarded-For header
- Handles load balancer forwarding

### 6. Rate Limiting

Prevent abuse and DoS attacks:

```typescript
events.use(rateLimitPlugin({
  perSecond: 100,        // Max 100 events per second
  perMinute: 5000,       // Max 5,000 per minute
  perHour: 100000,       // Max 100,000 per hour
  perDay: 1000000,       // Max 1,000,000 per day
}));
```

**Implementation**:
- Token bucket algorithm
- Sliding window tracking
- Per-subscriber rate limits
- Distributed rate limiting with Redis

## Security Best Practices

### 1. Secret Management

**✅ Do**:
```typescript
// Use environment variables
const secret = process.env.WEBHOOK_SECRET;

// Generate strong secrets (32+ bytes)
const secret = crypto.randomBytes(32).toString('hex');

// Rotate secrets regularly (every 90 days)
// Verify secrets at deployment time
```

**❌ Don't**:
```typescript
// Don't hardcode secrets
const secret = 'my-secret-123';  // ❌ Insecure

// Don't use weak secrets
const secret = 'password';  // ❌ Too short

// Don't commit secrets
git add .env  // ❌ Never commit secrets
```

### 2. Webhook Verification

**✅ Do**:
```typescript
// Always verify signature
const isValid = await verifySignature(request, secret);
if (!isValid) {
  return res.status(401).send('Unauthorized');
}

// Always check timestamp
if (!isTimestampValid(event.timestamp)) {
  return res.status(400).send('Stale webhook');
}

// Always handle idempotency
const processed = await isEventProcessed(event.id);
if (processed) {
  return res.status(200).send('Already processed');
}
```

**❌ Don't**:
```typescript
// Don't skip signature verification
app.post('/webhook', (req, res) => {  // ❌ No verification
  handleEvent(req.body);
});

// Don't trust HTTP headers blindly
const clientIp = req.headers['x-client-ip'];  // ❌ Spoofable

// Don't log sensitive data
console.log('Secret:', secret);  // ❌ Logs secrets
console.log('Event:', event);    // ❌ Logs entire event
```

### 3. Error Handling

**✅ Do**:
```typescript
// Don't leak information in errors
throw new Error('Invalid signature');

// Log errors without sensitive data
logger.error('Webhook verification failed', {
  eventId: event.id,
  timestamp: new Date(),
  // Don't log: secret, payload, signature
});
```

**❌ Don't**:
```typescript
// Don't expose internal details
throw new Error(`Invalid HMAC: expected ${expected}, got ${actual}`);

// Don't log sensitive data
logger.error('Webhook failed', { secret, payload, signature });
```

### 4. TLS/HTTPS

**✅ Do**:
```typescript
// Always use HTTPS for webhook endpoints
const config = {
  webhookUrl: 'https://api.example.com/webhooks',  // ✅ HTTPS
};

// Verify TLS certificates
const agent = new https.Agent({
  rejectUnauthorized: true,  // ✅ Reject self-signed
});

// Use TLS 1.2+
const config = {
  minVersion: 'TLSv1.2',
};
```

**❌ Don't**:
```typescript
// Don't use HTTP for webhooks
webhookUrl: 'http://api.example.com/webhooks',  // ❌ Insecure

// Don't disable TLS verification
rejectUnauthorized: false,  // ❌ Accepts any certificate
```

### 5. Dependency Security

**✅ Do**:
```bash
# Audit dependencies regularly
npm audit
pnpm audit

# Update dependencies
npm update
pnpm update --interactive

# Check for known vulnerabilities
npm audit fix
pnpm audit --fix
```

**❌ Don't**:
```bash
npm install --legacy-peer-deps  # ❌ Bypasses safety checks
npm audit --registry=insecure   # ❌ Unsafe registry
```

### 6. Logging & Monitoring

**✅ Do**:
```typescript
// Log security events
logger.info('Signature verified', {
  eventId: event.id,
  subscriberId: subscriber.id,
  timestamp: new Date(),
});

// Monitor failed verifications
metrics.increment('signature_verification_failed', {
  reason: 'invalid_signature',
});

// Alert on suspicious activity
if (failedVerifications > threshold) {
  alertSecurityTeam('Multiple failed webhook verifications');
}
```

**❌ Don't**:
```typescript
// Don't log secrets or sensitive data
logger.info('Event received', { secret, signature, payload });

// Don't ignore failed verifications
try {
  verifySignature(req, secret);
} catch (e) {
  // ❌ Silently continue without handling
}
```

## Vulnerability Reporting

### Reporting Process

If you discover a security vulnerability, **please do NOT** open a public GitHub issue.

Instead:

1. **Email**: security@eventplatform.dev
2. **Include**:
   - Description of vulnerability
   - Affected versions
   - Steps to reproduce (if applicable)
   - Potential impact
   - Suggested fix (if available)

3. **Timeline**:
   - We will acknowledge receipt within 24 hours
   - We will provide an initial assessment within 3 days
   - We will release a patch within 7 days for critical vulnerabilities

### Security Advisories

Once a vulnerability is patched, we will:
1. Release a patch version (e.g., 1.0.1)
2. Post a security advisory
3. Credit the reporter (unless they wish to remain anonymous)

## Secure Defaults

The SDK follows the principle of "secure by default":

```typescript
// ✅ Signature validation required by default
const events = createEventPlatform({
  transport: httpTransport({
    webhookSecret: secret,  // Must be provided
    validateSignatures: true,  // Default: true
  }),
});

// ✅ Timestamp validation enabled
const config = {
  validateTimestamp: true,  // Default: true
  timestampWindow: 5 * 60 * 1000,  // 5 minutes
};

// ✅ HTTPS enforced
const config = {
  webhookUrl: 'https://api.example.com/webhooks',  // Must use HTTPS
};

// ✅ TLS verification enabled
const agent = new https.Agent({
  rejectUnauthorized: true,  // Default: true
});
```

## Compliance

The SDK is designed to support:
- **GDPR** - Data retention, deletion, encryption
- **HIPAA** - Audit logs, encryption, access controls
- **SOC 2** - Security monitoring, incident response
- **PCI DSS** - Secure transmission, no credential storage

## Security Updates

We release security updates as:
- **Critical** (CVSS 9.0+): Released immediately
- **High** (CVSS 7.0-8.9): Released within 1 week
- **Medium** (CVSS 4.0-6.9): Released within 1 month
- **Low** (CVSS < 4.0): Released in next minor version

## Third-Party Security Audits

We perform/welcome:
- Annual security audits
- Penetration testing
- Dependency scanning
- Code review

Contact security@eventplatform.dev for audit information.

## Version Support

Security updates are provided for:
- Current major version: 24 months
- Previous major version: 12 months
- Older versions: No support (upgrade recommended)

## Additional Resources

- [OWASP Web Security](https://owasp.org/www-project-web-security-testing-guide/)
- [Node.js Security Best Practices](https://nodejs.org/en/docs/guides/security/)
- [Node.js Security Working Group](https://github.com/nodejs/security-wg)
