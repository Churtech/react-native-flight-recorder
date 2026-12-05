import type { FlightRecorderStorageAdapter } from './types';

/**
 * Structural interface matching `@react-native-async-storage/async-storage`.
 * Works in both Expo and Bare React Native.
 */
export interface AsyncStorageLike {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export const DEFAULT_ASYNC_STORAGE_KEY = 'flight_recorder_logs';

export function createAsyncStorageAdapter(
  asyncStorage: AsyncStorageLike,
  storageKey: string = DEFAULT_ASYNC_STORAGE_KEY,
): FlightRecorderStorageAdapter {
  return {
    async read(): Promise<string | null> {
      return asyncStorage.getItem(storageKey);
    },

    async append(formattedEntry: string): Promise<void> {
      const existing = await asyncStorage.getItem(storageKey);
      const next = existing ? `${existing}\n${formattedEntry}` : formattedEntry;
      await asyncStorage.setItem(storageKey, next);
    },

    async write(content: string): Promise<void> {
      await asyncStorage.setItem(storageKey, content);
    },

    async clear(): Promise<void> {
      await asyncStorage.removeItem(storageKey);
    },
  };
}
