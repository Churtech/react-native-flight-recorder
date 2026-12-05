import { FlightLogLevel, getFlightLogLevelTag } from './flight-log-level';

export interface FlightLogEntry {
  readonly id: string;
  readonly timestamp: Date;
  readonly level: FlightLogLevel;
  readonly message: string;
  readonly tag?: string;
  readonly error?: unknown;
  readonly stackTrace?: string;
  readonly metadata?: Record<string, unknown>;
}

export interface FormatFlightLogEntryOptions {
  includeStackTrace?: boolean;
}

function safeStringify(value: unknown): string {
  if (typeof value === 'string') {
    return value;
  }
  if (value instanceof Error) {
    return value.message ? `${value.name}: ${value.message}` : value.name;
  }
  try {
    const seen = new WeakSet<object>();
    return JSON.stringify(value, (_key, val: unknown) => {
      if (typeof val === 'object' && val !== null) {
        if (seen.has(val)) {
          return '[Circular]';
        }
        seen.add(val);
      }
      return val;
    });
  } catch {
    return String(value);
  }
}

export function formatErrorValue(error: unknown): string {
  if (error instanceof Error) {
    return error.message ? `${error.name}: ${error.message}` : error.name;
  }
  return safeStringify(error);
}

export function formatFlightLogTimestamp(timestamp: Date): string {
  const iso = timestamp.toISOString();
  return iso.length >= 19 ? iso.substring(11, 19) : iso;
}

export function formatFlightLogEntry(
  entry: FlightLogEntry,
  options: FormatFlightLogEntryOptions = {},
): string {
  const { includeStackTrace = true } = options;
  const time = formatFlightLogTimestamp(entry.timestamp);
  const tagPrefix = entry.tag && entry.tag.length > 0 ? `[${entry.tag}] ` : '';

  const parts: string[] = [
    `[${time}] [${getFlightLogLevelTag(entry.level)}] ${tagPrefix}${entry.message}`,
  ];

  if (entry.metadata && Object.keys(entry.metadata).length > 0) {
    parts.push(`  Metadata: ${safeStringify(entry.metadata)}`);
  }

  if (entry.error !== undefined && entry.error !== null) {
    parts.push(`  Error: ${formatErrorValue(entry.error)}`);
  }

  if (includeStackTrace && entry.stackTrace && entry.stackTrace.length > 0) {
    parts.push(`  StackTrace: ${entry.stackTrace}`);
  }

  return parts.join('\n');
}
