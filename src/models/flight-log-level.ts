export type FlightLogLevel = 'debug' | 'info' | 'warning' | 'error';

export const FLIGHT_LOG_LEVELS: readonly FlightLogLevel[] = [
  'debug',
  'info',
  'warning',
  'error',
] as const;

export const FLIGHT_LOG_LEVEL_TAG: Readonly<Record<FlightLogLevel, string>> = {
  debug: 'DEBUG',
  info: 'INFO',
  warning: 'WARN',
  error: 'ERROR',
};

export function getFlightLogLevelTag(level: FlightLogLevel): string {
  return FLIGHT_LOG_LEVEL_TAG[level];
}

export function isSevereLogLevel(level: FlightLogLevel): boolean {
  return level === 'warning' || level === 'error';
}
