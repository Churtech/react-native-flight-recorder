import { FlightRecorder } from '../core/flight-recorder';
import type { FlightRecorderHttpInterceptorOptions } from './flight-recorder-axios-interceptor';
import { FlightRecorderHttpSanitizer } from './flight-recorder-http-sanitizer';

export type FetchLike = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<Response>;

function headersToRecord(
  headers?: HeadersInit,
  sanitize = true,
): Record<string, unknown> | undefined {
  if (!headers) return undefined;

  const result: Record<string, unknown> = {};
  if (typeof Headers !== 'undefined' && headers instanceof Headers) {
    headers.forEach((value: string, key: string) => {
      result[key] = value;
    });
  } else if (Array.isArray(headers)) {
    for (const [key, value] of headers) {
      result[key] = value;
    }
  } else if (typeof headers === 'object') {
    for (const [key, value] of Object.entries(headers)) {
      result[key] = value;
    }
  }

  if (Object.keys(result).length === 0) return undefined;
  return sanitize ? FlightRecorderHttpSanitizer.sanitizeRecord(result) : result;
}

function parseBody(body: unknown, sanitize: boolean): unknown {
  if (body === undefined || body === null) return undefined;
  if (typeof body === 'string') {
    try {
      const parsed: unknown = JSON.parse(body);
      return sanitize
        ? FlightRecorderHttpSanitizer.sanitizeValue(parsed)
        : parsed;
    } catch {
      return body;
    }
  }
  if (typeof body === 'object') {
    return sanitize ? FlightRecorderHttpSanitizer.sanitizeValue(body) : body;
  }
  return String(body);
}

function resolveUrl(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.toString();
  if (typeof input === 'object' && input !== null && 'url' in input) {
    return String(input.url);
  }
  return String(input);
}

/**
 * Wraps `fetch` to automatically record HTTP requests, responses, latencies,
 * and redacted headers/payloads in the FlightRecorder.
 */
export function createFlightRecorderFetch(
  fetchImpl: FetchLike = globalThis.fetch.bind(globalThis),
  options: FlightRecorderHttpInterceptorOptions = {},
): FetchLike {
  const {
    recordHeaders = true,
    recordRequestBody = true,
    recordResponseBody = true,
    tag = 'HTTP',
    recorder = FlightRecorder.instance,
  } = options;

  return async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const startTime = Date.now();
    const url = resolveUrl(input);
    const method =
      init?.method ??
      (typeof input === 'object' && input !== null && 'method' in input
        ? String(input.method)
        : 'GET');
    const sanitize = recorder.options.sanitizeSecrets;
    const reqHeaders = recordHeaders
      ? headersToRecord(init?.headers, sanitize)
      : undefined;
    const reqBody = recordRequestBody
      ? parseBody(init?.body, sanitize)
      : undefined;

    try {
      const response = await fetchImpl(input, init);
      const durationMs = Date.now() - startTime;

      let resBody: unknown;
      if (recordResponseBody && typeof response.clone === 'function') {
        try {
          const text = await response.clone().text();
          resBody = text.length > 0 ? parseBody(text, sanitize) : undefined;
        } catch {
          resBody = undefined;
        }
      }

      recorder.logHttp({
        method,
        url,
        statusCode: response.status,
        durationMs,
        requestHeaders: reqHeaders,
        requestBody: reqBody,
        responseBody: resBody,
        tag,
      });

      return response;
    } catch (error) {
      const durationMs = Date.now() - startTime;
      recorder.logHttp({
        method,
        url,
        statusCode: 0,
        durationMs,
        requestHeaders: reqHeaders,
        requestBody: reqBody,
        responseBody: {
          error: error instanceof Error ? error.message : String(error),
        },
        error,
        stackTrace: error instanceof Error ? error.stack : undefined,
        tag,
      });
      throw error;
    }
  };
}
