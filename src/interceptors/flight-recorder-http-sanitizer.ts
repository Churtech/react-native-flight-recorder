export const REDACTED_VALUE = '***REDACTED***';

export const DEFAULT_SENSITIVE_KEYS: ReadonlySet<string> = new Set([
  'password',
  'pass',
  'pwd',
  'secret',
  'token',
  'access_token',
  'refresh_token',
  'authorization',
  'auth',
  'bearer',
  'pin',
  'cvv',
  'cvc',
  'card_number',
  'credit_card',
  'pan',
]);

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    !(value instanceof Date) &&
    !(value instanceof RegExp)
  );
}

function isSensitiveKey(key: string, sensitiveKeys: ReadonlySet<string>): boolean {
  const lower = key.toLowerCase();
  for (const sensitive of sensitiveKeys) {
    if (lower.includes(sensitive)) {
      return true;
    }
  }
  return false;
}

function sanitizeInternal(
  value: unknown,
  sensitiveKeys: ReadonlySet<string>,
  seen: WeakSet<object>,
): unknown {
  if (Array.isArray(value)) {
    if (seen.has(value)) {
      return '[Circular]';
    }
    seen.add(value);
    return value.map((item) => sanitizeInternal(item, sensitiveKeys, seen));
  }

  if (isPlainRecord(value)) {
    if (seen.has(value)) {
      return '[Circular]';
    }
    seen.add(value);

    const sanitized: Record<string, unknown> = {};
    for (const [key, entryValue] of Object.entries(value)) {
      if (isSensitiveKey(key, sensitiveKeys)) {
        sanitized[key] = REDACTED_VALUE;
      } else {
        sanitized[key] = sanitizeInternal(entryValue, sensitiveKeys, seen);
      }
    }
    return sanitized;
  }

  return value;
}

/**
 * Utility to sanitize and redact sensitive information from objects, headers,
 * and HTTP payloads before persisting them to the flight recorder.
 */
export class FlightRecorderHttpSanitizer {
  static readonly defaultSensitiveKeys = DEFAULT_SENSITIVE_KEYS;
  static readonly redactedValue = REDACTED_VALUE;

  static sanitizeRecord(
    record: Record<string, unknown>,
    sensitiveKeys: ReadonlySet<string> = DEFAULT_SENSITIVE_KEYS,
  ): Record<string, unknown> {
    return sanitizeInternal(
      record,
      sensitiveKeys,
      new WeakSet<object>(),
    ) as Record<string, unknown>;
  }

  static sanitizeValue(
    value: unknown,
    sensitiveKeys: ReadonlySet<string> = DEFAULT_SENSITIVE_KEYS,
  ): unknown {
    return sanitizeInternal(value, sensitiveKeys, new WeakSet<object>());
  }
}
