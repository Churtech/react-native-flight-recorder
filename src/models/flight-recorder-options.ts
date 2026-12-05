import type {
  FlightRecorderPlatformAdapters,
  FlightRecorderStorageAdapter,
} from '../adapters/types';

export interface FlightRecorderOptions {
  /** Maximum number of log entries retained in memory (ring buffer). Default: 500 */
  maxInMemoryLogs?: number;
  /** Whether to persist logs via the configured storage adapter or Web localStorage. Default: true */
  enableFilePersistence?: boolean;
  /** Maximum size in bytes before rotating the log file to `<logFileName>.old.log`. Default: 2 MB */
  maxFileSizeBytes?: number;
  /** Base filename used by file-based storage adapters. Default: 'flight_recorder.log' */
  logFileName?: string;
  /** Whether to echo each formatted log entry to console. Default: false */
  echoToConsole?: boolean;
  /** Whether to automatically redact sensitive keys from metadata and HTTP payloads. Default: true */
  sanitizeSecrets?: boolean;
  /** Whether to attach global JS/Promise error hooks automatically during init(). Default: false */
  attachErrorHooks?: boolean;
  /** Optional custom storage adapter (Expo FileSystem, RNFS, AsyncStorage, MMKV, etc.). */
  storageAdapter?: FlightRecorderStorageAdapter;
  /** Optional custom platform adapters (clipboard, share, haptics). */
  platformAdapters?: FlightRecorderPlatformAdapters;
}

export interface ResolvedFlightRecorderOptions {
  readonly maxInMemoryLogs: number;
  readonly enableFilePersistence: boolean;
  readonly maxFileSizeBytes: number;
  readonly logFileName: string;
  readonly echoToConsole: boolean;
  readonly sanitizeSecrets: boolean;
  readonly attachErrorHooks: boolean;
  readonly storageAdapter?: FlightRecorderStorageAdapter;
  readonly platformAdapters?: FlightRecorderPlatformAdapters;
}

export const DEFAULT_FLIGHT_RECORDER_OPTIONS: ResolvedFlightRecorderOptions = {
  maxInMemoryLogs: 500,
  enableFilePersistence: true,
  maxFileSizeBytes: 2 * 1024 * 1024,
  logFileName: 'flight_recorder.log',
  echoToConsole: false,
  sanitizeSecrets: true,
  attachErrorHooks: false,
};

export function resolveFlightRecorderOptions(
  options?: FlightRecorderOptions,
): ResolvedFlightRecorderOptions {
  return {
    maxInMemoryLogs:
      options?.maxInMemoryLogs ?? DEFAULT_FLIGHT_RECORDER_OPTIONS.maxInMemoryLogs,
    enableFilePersistence:
      options?.enableFilePersistence ??
      DEFAULT_FLIGHT_RECORDER_OPTIONS.enableFilePersistence,
    maxFileSizeBytes:
      options?.maxFileSizeBytes ?? DEFAULT_FLIGHT_RECORDER_OPTIONS.maxFileSizeBytes,
    logFileName:
      options?.logFileName ?? DEFAULT_FLIGHT_RECORDER_OPTIONS.logFileName,
    echoToConsole:
      options?.echoToConsole ?? DEFAULT_FLIGHT_RECORDER_OPTIONS.echoToConsole,
    sanitizeSecrets:
      options?.sanitizeSecrets ?? DEFAULT_FLIGHT_RECORDER_OPTIONS.sanitizeSecrets,
    attachErrorHooks:
      options?.attachErrorHooks ?? DEFAULT_FLIGHT_RECORDER_OPTIONS.attachErrorHooks,
    storageAdapter: options?.storageAdapter,
    platformAdapters: options?.platformAdapters,
  };
}
