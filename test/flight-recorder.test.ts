import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  attachAxiosFlightRecorder,
  AxiosErrorLike,
  AxiosInstanceLike,
  AxiosRequestConfigLike,
  AxiosResponseLike,
  createAsyncStorageAdapter,
  createExpoFileSystemAdapter,
  createFlightRecorderFetch,
  createRnfsStorageAdapter,
  ExpoFileSystemLike,
  FlightLogStorage,
  FlightRecorder,
  FlightRecorderHttpSanitizer,
  REDACTED_VALUE,
  RnfsLike,
} from '../src';

describe('FlightLogStorage', () => {
  it('retains only the latest maxInMemoryLogs entries (FIFO ring buffer)', () => {
    const storage = new FlightLogStorage({
      maxInMemoryLogs: 3,
      enableFilePersistence: false,
    });

    for (let i = 1; i <= 5; i += 1) {
      storage.addEntry({
        id: `id-${i}`,
        timestamp: new Date(),
        level: 'info',
        message: `Log #${i}`,
      });
    }

    expect(storage.count).toBe(3);
    expect(storage.getLogs().map((l) => l.message)).toEqual([
      'Log #3',
      'Log #4',
      'Log #5',
    ]);
  });

  it('filters logs by level, tag, and case-insensitive search query', () => {
    const storage = new FlightLogStorage({ enableFilePersistence: false });

    storage.addEntry({
      id: '1',
      timestamp: new Date(),
      level: 'debug',
      tag: 'UI',
      message: 'Rendering frame',
    });
    storage.addEntry({
      id: '2',
      timestamp: new Date(),
      level: 'info',
      tag: 'AUTH',
      message: 'User signed in',
    });
    storage.addEntry({
      id: '3',
      timestamp: new Date(),
      level: 'error',
      tag: 'PAYMENTS',
      message: 'Gateway timeout',
      error: new Error('ECONNRESET'),
    });

    expect(storage.getLogs({ filterLevel: 'error' })).toHaveLength(1);
    expect(storage.getLogs({ filterTag: 'AUTH' })).toHaveLength(1);
    expect(storage.getLogs({ searchQuery: 'econnreset' })).toHaveLength(1);
    expect(storage.getLogs({ searchQuery: 'nonexistent' })).toHaveLength(0);
  });

  it('notifies subscribers and resets count on clearLogs()', async () => {
    const storage = new FlightLogStorage({ enableFilePersistence: false });
    const listener = vi.fn();
    const unsubscribe = storage.subscribe(listener);

    storage.addEntry({
      id: '1',
      timestamp: new Date(),
      level: 'info',
      message: 'Hello',
    });
    expect(listener).toHaveBeenLastCalledWith(1);

    await storage.clearLogs();
    expect(storage.count).toBe(0);
    expect(listener).toHaveBeenLastCalledWith(0);

    unsubscribe();
  });

  it('rotates log file when size exceeds maxFileSizeBytes and hydrates on init', async () => {
    const files = new Map<string, string>();
    const mockExpoFs: ExpoFileSystemLike = {
      documentDirectory: 'file:///docs/',
      async getInfoAsync(uri) {
        const content = files.get(uri);
        return content !== undefined
          ? { exists: true, size: Buffer.byteLength(content, 'utf8') }
          : { exists: false };
      },
      async readAsStringAsync(uri) {
        return files.get(uri) ?? '';
      },
      async writeAsStringAsync(uri, contents) {
        files.set(uri, contents);
      },
      async deleteAsync(uri) {
        files.delete(uri);
      },
      async moveAsync({ from, to }) {
        const content = files.get(from);
        if (content !== undefined) {
          files.set(to, content);
          files.delete(from);
        }
      },
    };

    const adapter = createExpoFileSystemAdapter(mockExpoFs, {
      fileName: 'flight_recorder.log',
    });
    const storage = new FlightLogStorage({
      enableFilePersistence: true,
      maxFileSizeBytes: 30,
      logFileName: 'flight_recorder.log',
      storageAdapter: adapter,
    });

    await storage.init();
    storage.addEntry({
      id: '1',
      timestamp: new Date('2026-01-01T10:00:00.000Z'),
      level: 'info',
      message: 'First entry exceeding thirty bytes easily',
    });
    storage.addEntry({
      id: '2',
      timestamp: new Date('2026-01-01T10:00:01.000Z'),
      level: 'error',
      message: 'Second entry after rotation',
    });
    await storage.flush();

    expect(files.has('file:///docs/flight_recorder.log.old.log')).toBe(true);
    expect(files.get('file:///docs/flight_recorder.log')).toContain(
      'Second entry after rotation',
    );

    // Hydrate into a fresh storage instance
    const hydrated = new FlightLogStorage({
      enableFilePersistence: true,
      storageAdapter: adapter,
    });
    await hydrated.init();
    expect(hydrated.count).toBe(1);
    expect(hydrated.getLogs()[0]?.level).toBe('error');
  });
});

describe('FlightRecorderHttpSanitizer', () => {
  it('redacts deeply nested sensitive keys inside objects and arrays without mutating input', () => {
    const input = {
      user: 'alice',
      password: 'plainPassword',
      credentials: {
        token: 'jwt_123',
        scope: 'read',
      },
      cards: [{ credit_card: '4111-1111', label: 'Primary' }],
    };

    const sanitized = FlightRecorderHttpSanitizer.sanitizeRecord(input);

    expect(sanitized.user).toBe('alice');
    expect(sanitized.password).toBe(REDACTED_VALUE);
    expect((sanitized.credentials as Record<string, unknown>).token).toBe(
      REDACTED_VALUE,
    );
    expect((sanitized.credentials as Record<string, unknown>).scope).toBe(
      'read',
    );
    expect(
      ((sanitized.cards as Array<Record<string, unknown>>)[0])?.credit_card,
    ).toBe(REDACTED_VALUE);
    expect(
      ((sanitized.cards as Array<Record<string, unknown>>)[0])?.label,
    ).toBe('Primary');
    // Original object untouched
    expect(input.password).toBe('plainPassword');
  });

  it('guards against circular object references', () => {
    const circular: Record<string, unknown> = { name: 'node', secret: 'abc' };
    circular.self = circular;

    const sanitized = FlightRecorderHttpSanitizer.sanitizeRecord(circular);
    expect(sanitized.secret).toBe(REDACTED_VALUE);
    expect(sanitized.self).toBe('[Circular]');
  });
});

describe('FlightRecorder Facade', () => {
  afterEach(() => {
    FlightRecorder.instance.resetForTesting();
  });

  it('formats logHttp and automatically redacts secrets in metadata', async () => {
    await FlightRecorder.instance.init({ enableFilePersistence: false });

    FlightRecorder.instance.logHttp({
      method: 'post',
      url: 'https://api.example.com/login',
      statusCode: 200,
      durationMs: 145,
      requestHeaders: { Authorization: 'Bearer super-secret' },
      requestBody: { email: 'a@b.com', password: 'secret' },
    });

    const logs = FlightRecorder.instance.getLogs();
    expect(logs).toHaveLength(1);
    expect(logs[0]?.level).toBe('info');
    expect(logs[0]?.message).toBe(
      'HTTP POST https://api.example.com/login [200] (145ms)',
    );
    expect(
      (logs[0]?.metadata?.req_headers as Record<string, unknown>)?.Authorization,
    ).toBe(REDACTED_VALUE);
    expect(
      (logs[0]?.metadata?.req_body as Record<string, unknown>)?.password,
    ).toBe(REDACTED_VALUE);
  });

  it('formats setDiagnosticHeader with appVersion+buildNumber and customFields', async () => {
    await FlightRecorder.instance.init({ enableFilePersistence: false });

    FlightRecorder.instance.setDiagnosticHeader({
      appName: 'DemoApp',
      appVersion: '1.2.0',
      buildNumber: '42',
      deviceModel: 'iPhone 15',
      customFields: { Env: 'staging' },
    });

    const logs = FlightRecorder.instance.getLogs({ filterTag: 'DIAGNOSTICS' });
    expect(logs).toHaveLength(1);
    expect(logs[0]?.message).toContain('App Name    : DemoApp');
    expect(logs[0]?.message).toContain('App Version : 1.2.0+42');
    expect(logs[0]?.message).toContain('Env         : staging');
  });

  it('installs and uninstalls global ErrorUtils hooks cleanly', async () => {
    const originalHandler = vi.fn();
    let currentHandler: ((err: unknown, isFatal?: boolean) => void) | undefined =
      originalHandler;

    const g = globalThis as unknown as {
      ErrorUtils?: {
        getGlobalHandler: () => typeof currentHandler;
        setGlobalHandler: (h: typeof currentHandler) => void;
      };
    };

    const previousErrorUtils = g.ErrorUtils;
    g.ErrorUtils = {
      getGlobalHandler: () => currentHandler,
      setGlobalHandler: (h) => {
        currentHandler = h;
      },
    };

    try {
      await FlightRecorder.instance.init({
        enableFilePersistence: false,
        attachErrorHooks: true,
      });

      const crash = new Error('Fatal JS crash');
      currentHandler?.(crash, true);

      const errorLogs = FlightRecorder.instance.getLogs({
        filterTag: 'JS_ERROR',
      });
      expect(errorLogs).toHaveLength(1);
      expect(errorLogs[0]?.message).toBe('Fatal JS crash');
      expect(errorLogs[0]?.metadata?.isFatal).toBe(true);
      expect(originalHandler).toHaveBeenCalledWith(crash, true);

      FlightRecorder.instance.uninstallErrorHooks();
      expect(currentHandler).toBe(originalHandler);
    } finally {
      g.ErrorUtils = previousErrorUtils;
    }
  });
});

describe('HTTP Interceptors (Axios & fetch)', () => {
  afterEach(() => {
    FlightRecorder.instance.resetForTesting();
  });

  it('records Axios responses and errors with secret redaction', async () => {
    await FlightRecorder.instance.init({ enableFilePersistence: false });

    let reqFulfilled:
      | ((c: AxiosRequestConfigLike) => AxiosRequestConfigLike)
      | undefined;
    let resFulfilled:
      | ((r: AxiosResponseLike) => AxiosResponseLike)
      | undefined;
    let resRejected: ((e: AxiosErrorLike) => Promise<never>) | undefined;

    const mockAxios: AxiosInstanceLike = {
      interceptors: {
        request: {
          use: (fn) => {
            reqFulfilled = fn;
            return 1;
          },
          eject: vi.fn(),
        },
        response: {
          use: (ok, err) => {
            resFulfilled = ok;
            resRejected = err;
            return 2;
          },
          eject: vi.fn(),
        },
      },
    };

    const detach = attachAxiosFlightRecorder(mockAxios);

    const cfg = reqFulfilled!({
      method: 'post',
      baseURL: 'https://api.example.com',
      url: '/auth/login',
      headers: { Authorization: 'Bearer top-secret' },
      data: { user: 'bob', password: '123' },
    });

    resFulfilled!({
      status: 200,
      data: { access_token: 'tok_xyz', ok: true },
      config: cfg,
    });

    await expect(
      resRejected!({
        message: 'Network Error',
        code: 'ERR_NETWORK',
        config: { method: 'get', url: 'https://api.example.com/health' },
      }),
    ).rejects.toBeDefined();

    const logs = FlightRecorder.instance.getLogs();
    expect(logs).toHaveLength(2);
    expect(logs[0]?.message).toContain(
      'HTTP POST https://api.example.com/auth/login [200]',
    );
    expect(
      (logs[0]?.metadata?.req_headers as Record<string, unknown>)?.Authorization,
    ).toBe(REDACTED_VALUE);
    expect(
      (logs[0]?.metadata?.res_body as Record<string, unknown>)?.access_token,
    ).toBe(REDACTED_VALUE);

    expect(logs[1]?.level).toBe('error');
    expect(logs[1]?.message).toContain(
      'HTTP GET https://api.example.com/health [0]',
    );

    detach();
    expect(mockAxios.interceptors.request.eject).toHaveBeenCalledWith(1);
    expect(mockAxios.interceptors.response.eject).toHaveBeenCalledWith(2);
  });

  it('records fetch calls and redacts headers & JSON bodies', async () => {
    await FlightRecorder.instance.init({ enableFilePersistence: false });

    const mockFetch = vi.fn(async () => {
      return new Response(JSON.stringify({ token: 'secret_jwt', ok: true }), {
        status: 201,
      });
    });

    const wrappedFetch = createFlightRecorderFetch(mockFetch);
    await wrappedFetch('https://api.example.com/users', {
      method: 'POST',
      headers: { Authorization: 'Bearer abc' },
      body: JSON.stringify({ name: 'Jane', password: 'pw' }),
    });

    const logs = FlightRecorder.instance.getLogs();
    expect(logs).toHaveLength(1);
    expect(logs[0]?.message).toContain(
      'HTTP POST https://api.example.com/users [201]',
    );
    expect(
      (logs[0]?.metadata?.req_body as Record<string, unknown>)?.password,
    ).toBe(REDACTED_VALUE);
    expect(
      (logs[0]?.metadata?.res_body as Record<string, unknown>)?.token,
    ).toBe(REDACTED_VALUE);
  });
});

describe('Storage Adapters (RNFS & AsyncStorage)', () => {
  it('supports RNFS file rotation and file:// URI resolution', async () => {
    const files = new Map<string, string>();
    const mockRnfs: RnfsLike = {
      DocumentDirectoryPath: '/data/docs',
      exists: async (p) => files.has(p),
      readFile: async (p) => files.get(p) ?? '',
      writeFile: async (p, c) => {
        files.set(p, c);
      },
      appendFile: async (p, c) => {
        files.set(p, (files.get(p) ?? '') + c);
      },
      stat: async (p) => ({
        size: Buffer.byteLength(files.get(p) ?? '', 'utf8'),
      }),
      unlink: async (p) => {
        files.delete(p);
      },
      moveFile: async (from, to) => {
        files.set(to, files.get(from) ?? '');
        files.delete(from);
      },
    };

    const adapter = createRnfsStorageAdapter(mockRnfs);
    await adapter.read();
    await adapter.append('[INFO] first');
    expect(await adapter.getFileUri?.()).toBe(
      'file:///data/docs/flight_recorder.log',
    );
    await adapter.rotate?.('flight_recorder.log.old.log');
    expect(files.get('/data/docs/flight_recorder.log.old.log')).toContain(
      '[INFO] first',
    );
  });

  it('supports AsyncStorage read/write/clear', async () => {
    const store = new Map<string, string>();
    const adapter = createAsyncStorageAdapter({
      getItem: async (k) => store.get(k) ?? null,
      setItem: async (k, v) => {
        store.set(k, v);
      },
      removeItem: async (k) => {
        store.delete(k);
      },
    });

    await adapter.write?.('[INFO] persisted');
    expect(await adapter.read()).toBe('[INFO] persisted');
    await adapter.clear();
    expect(await adapter.read()).toBeNull();
  });
});
