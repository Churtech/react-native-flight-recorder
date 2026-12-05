import { FlightRecorder } from '../core/flight-recorder';
import { FlightRecorderHttpSanitizer } from './flight-recorder-http-sanitizer';

export interface FlightRecorderHttpInterceptorOptions {
  recordHeaders?: boolean;
  recordRequestBody?: boolean;
  recordResponseBody?: boolean;
  tag?: string;
  recorder?: FlightRecorder;
}

const START_TIME_KEY = '__flight_recorder_start_time__';

export interface AxiosRequestConfigLike {
  url?: string;
  baseURL?: string;
  method?: string;
  headers?: Record<string, unknown>;
  data?: unknown;
  [START_TIME_KEY]?: number;
}

export interface AxiosResponseLike {
  status?: number;
  data?: unknown;
  config?: AxiosRequestConfigLike;
}

export interface AxiosErrorLike {
  message?: string;
  code?: string;
  stack?: string;
  config?: AxiosRequestConfigLike;
  response?: AxiosResponseLike;
}

export interface AxiosInstanceLike {
  interceptors: {
    request: {
      use(
        onFulfilled: (config: AxiosRequestConfigLike) => AxiosRequestConfigLike,
      ): number;
      eject?(id: number): void;
    };
    response: {
      use(
        onFulfilled: (response: AxiosResponseLike) => AxiosResponseLike,
        onRejected: (error: AxiosErrorLike) => Promise<never>,
      ): number;
      eject?(id: number): void;
    };
  };
}

function buildFullUrl(config?: AxiosRequestConfigLike): string {
  if (!config) return 'UNKNOWN';
  const base = config.baseURL ?? '';
  const url = config.url ?? '';
  if (!base) return url || 'UNKNOWN';
  if (/^https?:\/\//i.test(url)) return url;
  return `${base.replace(/\/+$/, '')}/${url.replace(/^\/+/, '')}`;
}

function normalizeHeaders(
  headers: unknown,
  sanitize: boolean,
): Record<string, unknown> | undefined {
  if (!headers || typeof headers !== 'object') {
    return undefined;
  }
  const plain: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(headers as Record<string, unknown>)) {
    if (value !== undefined) {
      plain[key] = value;
    }
  }
  if (Object.keys(plain).length === 0) {
    return undefined;
  }
  return sanitize ? FlightRecorderHttpSanitizer.sanitizeRecord(plain) : plain;
}

function extractPayload(data: unknown, sanitize: boolean): unknown {
  if (data === undefined || data === null) {
    return undefined;
  }

  if (typeof data === 'string') {
    try {
      const parsed: unknown = JSON.parse(data);
      return sanitize
        ? FlightRecorderHttpSanitizer.sanitizeValue(parsed)
        : parsed;
    } catch {
      return data;
    }
  }

  if (typeof FormData !== 'undefined' && data instanceof FormData) {
    const record: Record<string, unknown> = {};
    const formEntries = (
      data as unknown as {
        forEach?: (cb: (value: unknown, key: string) => void) => void;
      }
    ).forEach;
    if (typeof formEntries === 'function') {
      formEntries.call(data, (value, key) => {
        if (typeof value === 'object' && value !== null && 'name' in value) {
          record[key] = `[File: ${(value as { name?: string }).name ?? 'blob'}]`;
        } else {
          record[key] = value;
        }
      });
    }
    return sanitize
      ? FlightRecorderHttpSanitizer.sanitizeRecord(record)
      : record;
  }

  if (typeof data === 'object') {
    return sanitize ? FlightRecorderHttpSanitizer.sanitizeValue(data) : data;
  }

  return String(data);
}

/**
 * Attaches request and response/error interceptors to any Axios instance.
 * Returns a detach function to eject both interceptors cleanly.
 */
export function attachAxiosFlightRecorder(
  axiosInstance: AxiosInstanceLike,
  options: FlightRecorderHttpInterceptorOptions = {},
): () => void {
  const {
    recordHeaders = true,
    recordRequestBody = true,
    recordResponseBody = true,
    tag = 'HTTP',
    recorder = FlightRecorder.instance,
  } = options;

  const reqId = axiosInstance.interceptors.request.use((config) => {
    config[START_TIME_KEY] = Date.now();
    return config;
  });

  const resId = axiosInstance.interceptors.response.use(
    (response) => {
      const config = response.config;
      const startTime = config?.[START_TIME_KEY];
      const durationMs =
        startTime !== undefined ? Date.now() - startTime : 0;
      const sanitize = recorder.options.sanitizeSecrets;

      recorder.logHttp({
        method: config?.method ?? 'GET',
        url: buildFullUrl(config),
        statusCode: response.status ?? 200,
        durationMs,
        requestHeaders: recordHeaders
          ? normalizeHeaders(config?.headers, sanitize)
          : undefined,
        requestBody: recordRequestBody
          ? extractPayload(config?.data, sanitize)
          : undefined,
        responseBody: recordResponseBody
          ? extractPayload(response.data, sanitize)
          : undefined,
        tag,
      });

      return response;
    },
    (error) => {
      const config = error?.config;
      const startTime = config?.[START_TIME_KEY];
      const durationMs =
        startTime !== undefined ? Date.now() - startTime : 0;
      const sanitize = recorder.options.sanitizeSecrets;

      const resBody =
        recordResponseBody && error?.response
          ? extractPayload(error.response.data, sanitize)
          : undefined;

      recorder.logHttp({
        method: config?.method ?? 'GET',
        url: buildFullUrl(config),
        statusCode: error?.response?.status ?? 0,
        durationMs,
        requestHeaders: recordHeaders
          ? normalizeHeaders(config?.headers, sanitize)
          : undefined,
        requestBody: recordRequestBody
          ? extractPayload(config?.data, sanitize)
          : undefined,
        responseBody: resBody ?? {
          error: error?.message ?? 'Unknown HTTP error',
          ...(error?.code ? { code: error.code } : {}),
        },
        error,
        stackTrace: error?.stack,
        tag,
      });

      return Promise.reject(error);
    },
  );

  return () => {
    axiosInstance.interceptors.request.eject?.(reqId);
    axiosInstance.interceptors.response.eject?.(resId);
  };
}
