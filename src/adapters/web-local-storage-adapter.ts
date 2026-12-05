import type { FlightRecorderStorageAdapter } from './types';

export const DEFAULT_WEB_STORAGE_KEY = 'flight_recorder_logs';

interface WebStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getLocalStorage(): WebStorageLike | null {
  try {
    const g = globalThis as unknown as {
      window?: { localStorage?: WebStorageLike };
      localStorage?: WebStorageLike;
    };
    return g.window?.localStorage ?? g.localStorage ?? null;
  } catch {
    return null;
  }
}

export function isWebLocalStorageAvailable(): boolean {
  return getLocalStorage() !== null;
}

export function createWebLocalStorageAdapter(
  storageKey: string = DEFAULT_WEB_STORAGE_KEY,
): FlightRecorderStorageAdapter {
  return {
    async read(): Promise<string | null> {
      try {
        return getLocalStorage()?.getItem(storageKey) ?? null;
      } catch {
        return null;
      }
    },

    async append(formattedEntry: string): Promise<void> {
      try {
        const storage = getLocalStorage();
        if (!storage) return;
        const current = storage.getItem(storageKey);
        const next = current ? `${current}\n${formattedEntry}` : formattedEntry;
        storage.setItem(storageKey, next);
      } catch {
        // Ignore quota or privacy mode errors on web
      }
    },

    async write(content: string): Promise<void> {
      try {
        getLocalStorage()?.setItem(storageKey, content);
      } catch {
        // Ignore quota or privacy mode errors on web
      }
    },

    async clear(): Promise<void> {
      try {
        getLocalStorage()?.removeItem(storageKey);
      } catch {
        // Ignore errors on web
      }
    },
  };
}
