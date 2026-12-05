// Core Facade
export {
  FlightRecorder,
  type DiagnosticHeaderParams,
  type FlightRecorderHttpLogParams,
  type FlightRecorderLogParams,
  type InstallErrorHooksOptions,
} from './core/flight-recorder';

// Models
export {
  FLIGHT_LOG_LEVEL_TAG,
  FLIGHT_LOG_LEVELS,
  getFlightLogLevelTag,
  isSevereLogLevel,
  type FlightLogLevel,
} from './models/flight-log-level';
export {
  formatErrorValue,
  formatFlightLogEntry,
  formatFlightLogTimestamp,
  type FlightLogEntry,
  type FormatFlightLogEntryOptions,
} from './models/flight-log-entry';
export {
  DEFAULT_FLIGHT_RECORDER_OPTIONS,
  resolveFlightRecorderOptions,
  type FlightRecorderOptions,
  type ResolvedFlightRecorderOptions,
} from './models/flight-recorder-options';
export {
  createSpanishFlightRecorderStrings,
  DEFAULT_FLIGHT_RECORDER_STRINGS,
  resolveFlightRecorderStrings,
  type FlightRecorderStrings,
} from './models/flight-recorder-strings';
export {
  colorForLogLevel,
  createDarkConsoleFlightRecorderTheme,
  DEFAULT_FLIGHT_RECORDER_THEME,
  resolveFlightRecorderTheme,
  type FlightRecorderTheme,
} from './models/flight-recorder-theme';
export { type FlightRecorderIcons } from './models/flight-recorder-icons';

// Storage & Adapters
export {
  createFlightLogEntryId,
  FlightLogStorage,
  type FlightLogCountListener,
  type FlightLogFilter,
} from './storage/flight-log-storage';
export {
  type FlightRecorderClipboardAdapter,
  type FlightRecorderHapticsAdapter,
  type FlightRecorderHapticStyle,
  type FlightRecorderPlatformAdapters,
  type FlightRecorderShareAdapter,
  type FlightRecorderSharePayload,
  type FlightRecorderStorageAdapter,
} from './adapters/types';
export {
  createWebLocalStorageAdapter,
  DEFAULT_WEB_STORAGE_KEY,
  isWebLocalStorageAvailable,
} from './adapters/web-local-storage-adapter';
export {
  createExpoFileSystemAdapter,
  type ExpoFileSystemAdapterOptions,
  type ExpoFileSystemLike,
} from './adapters/expo-file-system-adapter';
export {
  createRnfsStorageAdapter,
  type RnfsLike,
  type RnfsStorageAdapterOptions,
} from './adapters/rnfs-storage-adapter';
export {
  createAsyncStorageAdapter,
  DEFAULT_ASYNC_STORAGE_KEY,
  type AsyncStorageLike,
} from './adapters/async-storage-adapter';
export {
  createExpoClipboardAdapter,
  createExpoHapticsAdapter,
  createExpoSharingAdapter,
  createRnClipboardAdapter,
  defaultClipboardAdapter,
  defaultHapticsAdapter,
  defaultShareAdapter,
  resolvePlatformAdapters,
} from './adapters/platform-adapters';

// Sanitizer & HTTP Interceptors
export {
  DEFAULT_SENSITIVE_KEYS,
  FlightRecorderHttpSanitizer,
  REDACTED_VALUE,
} from './interceptors/flight-recorder-http-sanitizer';
export {
  attachAxiosFlightRecorder,
  type AxiosErrorLike,
  type AxiosInstanceLike,
  type AxiosRequestConfigLike,
  type AxiosResponseLike,
  type FlightRecorderHttpInterceptorOptions,
} from './interceptors/flight-recorder-axios-interceptor';
export {
  createFlightRecorderFetch,
  type FetchLike,
} from './interceptors/flight-recorder-fetch';

// UI Components
export {
  FlightRecorderErrorBoundary,
  type FlightRecorderErrorBoundaryProps,
} from './ui/flight-recorder-error-boundary';
export {
  FlightRecorderModal,
  type FlightRecorderModalProps,
} from './ui/flight-recorder-modal';
export {
  FlightRecorderTrigger,
  type FlightRecorderTriggerMode,
  type FlightRecorderTriggerProps,
} from './ui/flight-recorder-trigger';
export {
  FlightRecorderProvider,
  useFlightRecorderViewer,
  type FlightRecorderProviderProps,
  type FlightRecorderViewerContextValue,
  type FlightRecorderViewerOverrides,
} from './ui/flight-recorder-provider';
