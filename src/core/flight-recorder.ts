import {
  resolvePlatformAdapters,
} from '../adapters/platform-adapters';
import type { FlightRecorderPlatformAdapters } from '../adapters/types';
import { FlightRecorderHttpSanitizer } from '../interceptors/flight-recorder-http-sanitizer';
import type { FlightLogEntry } from '../models/flight-log-entry';
import type { FlightLogLevel } from '../models/flight-log-level';
import type {
  FlightRecorderOptions,
  ResolvedFlightRecorderOptions,
} from '../models/flight-recorder-options';
import {
  createFlightLogEntryId,
  FlightLogFilter,
  FlightLogStorage,
} from '../storage/flight-log-storage';

export interface FlightRecorderLogParams {
  level?: FlightLogLevel;
  tag?: string;
  error?: unknown;
  stackTrace?: string;
  metadata?: Record<string, unknown>;
}

export interface FlightRecorderHttpLogParams {
  method: string;
  url: string;
  statusCode?: number | null;
  durationMs?: number;
  requestHeaders?: Record<string, unknown>;
  requestBody?: unknown;
  responseBody?: unknown;
  error?: unknown;
  stackTrace?: string;
  tag?: string;
}

export interface DiagnosticHeaderParams {
  appName?: string;
  appVersion?: string;
  buildNumber?: string;
  osVersion?: string;
  deviceModel?: string;
  userId?: string;
  customFields?: Record<string, string>;
  reason?: string;
}

export interface InstallErrorHooksOptions {
  recordGlobalErrors?: boolean;
  recordUnhandledRejections?: boolean;
}

interface GlobalErrorUtilsLike {
  getGlobalHandler?: () => ((error: unknown, isFatal?: boolean) => void) | undefined;
  setGlobalHandler?: (handler: (error: unknown, isFatal?: boolean) => void) => void;
}

interface UnhandledRejectionEventLike {
  reason?: unknown;
}

function extractStackTrace(error?: unknown, explicitStack?: string): string | undefined {
  if (explicitStack) {
    return explicitStack;
  }
  if (error instanceof Error && error.stack) {
    return error.stack;
  }
  return undefined;
}

/**
 * Main entry point and facade for the Flight Recorder diagnostic blackbox.
 *
 * Works identically across Expo, Bare React Native, and Web.
 */
export class FlightRecorder {
  private static _instance: FlightRecorder = new FlightRecorder();

  private _storage: FlightLogStorage = new FlightLogStorage();
  private _initialized = false;
  private _errorHooksInstalled = false;
  private _originalGlobalErrorHandler?: (error: unknown, isFatal?: boolean) => void;
  private _installedGlobalHandler?: (error: unknown, isFatal?: boolean) => void;
  private _unhandledRejectionListener?: (event: UnhandledRejectionEventLike) => void;
  private _previousOnUnhandledRejection?: ((event: UnhandledRejectionEventLike) => void) | null;

  private constructor() {}

  static get instance(): FlightRecorder {
    return FlightRecorder._instance;
  }

  get storage(): FlightLogStorage {
    return this._storage;
  }

  get options(): ResolvedFlightRecorderOptions {
    return this._storage.options;
  }

  get logCount(): number {
    return this._storage.count;
  }

  get isInitialized(): boolean {
    return this._initialized;
  }

  subscribe(listener: (count: number) => void): () => void {
    return this._storage.subscribe(listener);
  }

  async init(options?: FlightRecorderOptions): Promise<void> {
    if (this._initialized) {
      return;
    }

    this._storage = new FlightLogStorage(options);
    await this._storage.init();
    this._initialized = true;

    if (this._storage.options.attachErrorHooks) {
      this.installErrorHooks();
    }
  }

  /**
   * Hooks into React Native's `ErrorUtils.setGlobalHandler` and global
   * unhandled promise rejections to automatically capture uncaught errors.
   */
  installErrorHooks(options: InstallErrorHooksOptions = {}): void {
    if (this._errorHooksInstalled) {
      return;
    }

    const {
      recordGlobalErrors = true,
      recordUnhandledRejections = true,
    } = options;

    const g = globalThis as unknown as {
      ErrorUtils?: GlobalErrorUtilsLike;
      addEventListener?: (
        type: string,
        listener: (event: UnhandledRejectionEventLike) => void,
      ) => void;
      onunhandledrejection?: ((event: UnhandledRejectionEventLike) => void) | null;
    };

    if (recordGlobalErrors && g.ErrorUtils?.setGlobalHandler) {
      this._originalGlobalErrorHandler = g.ErrorUtils.getGlobalHandler?.();
      this._installedGlobalHandler = (errorObj: unknown, isFatal?: boolean) => {
        const message =
          errorObj instanceof Error ? errorObj.message : String(errorObj);
        this.error(message, {
          tag: 'JS_ERROR',
          error: errorObj,
          stackTrace: extractStackTrace(errorObj),
          metadata: isFatal !== undefined ? { isFatal } : undefined,
        });
        this._originalGlobalErrorHandler?.(errorObj, isFatal);
      };
      g.ErrorUtils.setGlobalHandler(this._installedGlobalHandler);
    }

    if (recordUnhandledRejections) {
      const listener = (event: UnhandledRejectionEventLike) => {
        const reason = event?.reason ?? event;
        const message =
          reason instanceof Error ? reason.message : String(reason);
        this.error(message, {
          tag: 'UNCAUGHT_ASYNC',
          error: reason,
          stackTrace: extractStackTrace(reason),
        });
      };

      if (typeof g.addEventListener === 'function') {
        this._unhandledRejectionListener = listener;
        g.addEventListener('unhandledrejection', listener);
      } else {
        this._previousOnUnhandledRejection = g.onunhandledrejection;
        this._unhandledRejectionListener = listener;
        g.onunhandledrejection = (event: UnhandledRejectionEventLike) => {
          listener(event);
          this._previousOnUnhandledRejection?.(event);
        };
      }
    }

    this._errorHooksInstalled = true;
  }

  /**
   * Restores previously wrapped global error and unhandled rejection handlers.
   */
  uninstallErrorHooks(): void {
    if (!this._errorHooksInstalled) {
      return;
    }

    const g = globalThis as unknown as {
      ErrorUtils?: GlobalErrorUtilsLike;
      removeEventListener?: (
        type: string,
        listener: (event: UnhandledRejectionEventLike) => void,
      ) => void;
      onunhandledrejection?: ((event: UnhandledRejectionEventLike) => void) | null;
    };

    if (
      g.ErrorUtils?.setGlobalHandler &&
      this._originalGlobalErrorHandler &&
      g.ErrorUtils.getGlobalHandler?.() === this._installedGlobalHandler
    ) {
      g.ErrorUtils.setGlobalHandler(this._originalGlobalErrorHandler);
    }

    if (this._unhandledRejectionListener) {
      if (typeof g.removeEventListener === 'function') {
        g.removeEventListener(
          'unhandledrejection',
          this._unhandledRejectionListener,
        );
      } else {
        g.onunhandledrejection = this._previousOnUnhandledRejection ?? null;
      }
    }

    this._originalGlobalErrorHandler = undefined;
    this._installedGlobalHandler = undefined;
    this._unhandledRejectionListener = undefined;
    this._previousOnUnhandledRejection = undefined;
    this._errorHooksInstalled = false;
  }

  debug(
    message: string,
    options?: { tag?: string; metadata?: Record<string, unknown> },
  ): void {
    this.log(message, {
      level: 'debug',
      tag: options?.tag,
      metadata: options?.metadata,
    });
  }

  info(
    message: string,
    options?: { tag?: string; metadata?: Record<string, unknown> },
  ): void {
    this.log(message, {
      level: 'info',
      tag: options?.tag,
      metadata: options?.metadata,
    });
  }

  warn(
    message: string,
    options?: {
      tag?: string;
      error?: unknown;
      stackTrace?: string;
      metadata?: Record<string, unknown>;
    },
  ): void {
    this.log(message, {
      level: 'warning',
      tag: options?.tag,
      error: options?.error,
      stackTrace: options?.stackTrace,
      metadata: options?.metadata,
    });
  }

  error(
    message: string,
    options?: {
      tag?: string;
      error?: unknown;
      stackTrace?: string;
      metadata?: Record<string, unknown>;
    },
  ): void {
    this.log(message, {
      level: 'error',
      tag: options?.tag,
      error: options?.error,
      stackTrace: options?.stackTrace,
      metadata: options?.metadata,
    });
  }

  log(message: string, params: FlightRecorderLogParams = {}): void {
    const {
      level = 'info',
      tag,
      error,
      stackTrace,
      metadata,
    } = params;

    const sanitizedMeta =
      metadata !== undefined
        ? this._storage.options.sanitizeSecrets
          ? FlightRecorderHttpSanitizer.sanitizeRecord(metadata)
          : metadata
        : undefined;

    const entry: FlightLogEntry = {
      id: createFlightLogEntryId(),
      timestamp: new Date(),
      level,
      message,
      tag,
      error,
      stackTrace: extractStackTrace(error, stackTrace),
      metadata: sanitizedMeta,
    };

    this._storage.addEntry(entry);
  }

  logHttp(params: FlightRecorderHttpLogParams): void {
    const {
      method,
      url,
      statusCode,
      durationMs,
      requestHeaders,
      requestBody,
      responseBody,
      error,
      stackTrace,
      tag = 'HTTP',
    } = params;

    const upperMethod = method.toUpperCase();
    const status =
      statusCode !== undefined && statusCode !== null
        ? String(statusCode)
        : 'FAILED';
    const durStr =
      durationMs !== undefined ? `${Math.round(durationMs)}ms` : '-';
    const isSuccess =
      statusCode !== undefined &&
      statusCode !== null &&
      statusCode >= 200 &&
      statusCode < 400;

    const meta: Record<string, unknown> = {
      method: upperMethod,
      url,
      status,
      duration: durStr,
    };

    if (requestHeaders && Object.keys(requestHeaders).length > 0) {
      meta.req_headers = requestHeaders;
    }
    if (requestBody !== undefined && requestBody !== null) {
      meta.req_body = requestBody;
    }
    if (responseBody !== undefined && responseBody !== null) {
      meta.res_body = responseBody;
    }

    this.log(`HTTP ${upperMethod} ${url} [${status}] (${durStr})`, {
      level: isSuccess ? 'info' : 'error',
      tag,
      error,
      stackTrace,
      metadata: meta,
    });
  }

  setDiagnosticHeader(params: DiagnosticHeaderParams = {}): void {
    const {
      appName,
      appVersion,
      buildNumber,
      osVersion,
      deviceModel,
      userId,
      customFields,
      reason = 'APP STARTUP',
    } = params;

    const lines: string[] = [`=== SESSION DIAGNOSTIC HEADER (${reason}) ===`];

    if (appName !== undefined) {
      lines.push(`  App Name    : ${appName}`);
    }
    if (appVersion !== undefined) {
      const versionStr =
        buildNumber !== undefined ? `${appVersion}+${buildNumber}` : appVersion;
      lines.push(`  App Version : ${versionStr}`);
    }
    if (deviceModel !== undefined) {
      lines.push(`  Device Model: ${deviceModel}`);
    }
    if (osVersion !== undefined) {
      lines.push(`  OS Version  : ${osVersion}`);
    }
    if (userId !== undefined) {
      lines.push(`  User ID     : ${userId}`);
    }
    if (customFields) {
      for (const [key, value] of Object.entries(customFields)) {
        lines.push(`  ${key.padEnd(12)}: ${value}`);
      }
    }

    lines.push('==============================================');

    this.log(lines.join('\n'), {
      level: 'info',
      tag: 'DIAGNOSTICS',
    });
  }

  getLogs(filter?: FlightLogFilter): FlightLogEntry[] {
    return this._storage.getLogs(filter);
  }

  getLogsAsString(filter?: FlightLogFilter): string {
    return this._storage.getLogsAsString(filter);
  }

  async clear(): Promise<void> {
    await this._storage.clearLogs();
  }

  async flush(): Promise<void> {
    await this._storage.flush();
  }

  async exportLogs(options?: {
    subject?: string;
    platformAdapters?: FlightRecorderPlatformAdapters;
  }): Promise<void> {
    const adapters = resolvePlatformAdapters(
      options?.platformAdapters ?? this._storage.options.platformAdapters,
    );
    const fileUri = await this._storage.getLogFileUri();
    const message = this._storage.getLogsAsString();
    await adapters.share.share({
      title: options?.subject ?? 'App Diagnostic Logs',
      message,
      fileUri,
    });
  }

  /**
   * Resets the singleton state. Intended for automated tests only.
   */
  resetForTesting(): void {
    this.uninstallErrorHooks();
    this._storage = new FlightLogStorage();
    this._initialized = false;
  }
}
