import { FlightLogLevel } from './flight-log-level';

export interface FlightRecorderTheme {
  debugColor: string;
  infoColor: string;
  warningColor: string;
  errorColor: string;
  backgroundColor: string;
  cardColor: string;
  textColor: string;
  mutedTextColor: string;
  borderColor: string;
  primaryColor: string;
  secondaryColor: string;
  toastBackgroundColor: string;
  toastTextColor: string;
  borderRadius: number;
  monospaceFontFamily?: string;
}

export const DEFAULT_FLIGHT_RECORDER_THEME: Readonly<FlightRecorderTheme> = {
  debugColor: '#78909C',
  infoColor: '#1E88E5',
  warningColor: '#FB8C00',
  errorColor: '#E53935',
  backgroundColor: '#FFFFFF',
  cardColor: '#F5F6F8',
  textColor: '#1C1E21',
  mutedTextColor: '#6B7280',
  borderColor: '#E5E7EB',
  primaryColor: '#1E88E5',
  secondaryColor: '#5C6BC0',
  toastBackgroundColor: '#1F2937',
  toastTextColor: '#FFFFFF',
  borderRadius: 16,
};

export function createDarkConsoleFlightRecorderTheme(
  overrides?: Partial<FlightRecorderTheme>,
): FlightRecorderTheme {
  return {
    debugColor: '#B0BEC5',
    infoColor: '#64B5F6',
    warningColor: '#FFB74D',
    errorColor: '#E57373',
    backgroundColor: '#121212',
    cardColor: '#1E1E1E',
    textColor: '#F3F4F6',
    mutedTextColor: '#9CA3AF',
    borderColor: '#2E2E2E',
    primaryColor: '#64B5F6',
    secondaryColor: '#90CAF9',
    toastBackgroundColor: '#F3F4F6',
    toastTextColor: '#111827',
    borderRadius: 16,
    ...overrides,
  };
}

export function resolveFlightRecorderTheme(
  theme?: Partial<FlightRecorderTheme>,
): FlightRecorderTheme {
  return {
    ...DEFAULT_FLIGHT_RECORDER_THEME,
    ...theme,
  };
}

export function colorForLogLevel(
  theme: Pick<
    FlightRecorderTheme,
    'debugColor' | 'infoColor' | 'warningColor' | 'errorColor'
  >,
  level: FlightLogLevel,
): string {
  switch (level) {
    case 'debug':
      return theme.debugColor;
    case 'info':
      return theme.infoColor;
    case 'warning':
      return theme.warningColor;
    case 'error':
      return theme.errorColor;
  }
}
