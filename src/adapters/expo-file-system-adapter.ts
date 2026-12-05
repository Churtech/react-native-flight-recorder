import type { FlightRecorderStorageAdapter } from './types';

/**
 * Structural interface matching `expo-file-system` (legacy/classic API) so consumers
 * can pass `import * as FileSystem from 'expo-file-system'` with zero hard dependency.
 */
export interface ExpoFileSystemLike {
  documentDirectory?: string | null;
  cacheDirectory?: string | null;
  getInfoAsync(
    fileUri: string,
  ): Promise<{ exists: boolean; size?: number }>;
  readAsStringAsync(fileUri: string): Promise<string>;
  writeAsStringAsync(fileUri: string, contents: string): Promise<void>;
  deleteAsync(
    fileUri: string,
    options?: { idempotent?: boolean },
  ): Promise<void>;
  moveAsync(options: { from: string; to: string }): Promise<void>;
}

export interface ExpoFileSystemAdapterOptions {
  fileName?: string;
  baseDirectory?: string;
}

function normalizeDir(dir: string): string {
  return dir.endsWith('/') ? dir : `${dir}/`;
}

/**
 * Creates a rotating file storage adapter backed by `expo-file-system`.
 */
export function createExpoFileSystemAdapter(
  fileSystem: ExpoFileSystemLike,
  options: ExpoFileSystemAdapterOptions = {},
): FlightRecorderStorageAdapter {
  const fileName = options.fileName ?? 'flight_recorder.log';
  const rawBaseDir =
    options.baseDirectory ??
    fileSystem.documentDirectory ??
    fileSystem.cacheDirectory ??
    '';
  const baseDir = rawBaseDir ? normalizeDir(rawBaseDir) : '';
  const fileUri = `${baseDir}${fileName}`;

  return {
    async read(): Promise<string | null> {
      if (!baseDir) return null;
      const info = await fileSystem.getInfoAsync(fileUri);
      if (!info.exists) {
        await fileSystem.writeAsStringAsync(fileUri, '');
        return '';
      }
      return fileSystem.readAsStringAsync(fileUri);
    },

    async append(formattedEntry: string): Promise<void> {
      if (!baseDir) return;
      const info = await fileSystem.getInfoAsync(fileUri);
      const existing = info.exists
        ? await fileSystem.readAsStringAsync(fileUri)
        : '';
      const next = existing
        ? `${existing}${existing.endsWith('\n') ? '' : '\n'}${formattedEntry}\n`
        : `${formattedEntry}\n`;
      await fileSystem.writeAsStringAsync(fileUri, next);
    },

    async write(content: string): Promise<void> {
      if (!baseDir) return;
      await fileSystem.writeAsStringAsync(fileUri, content);
    },

    async clear(): Promise<void> {
      if (!baseDir) return;
      const info = await fileSystem.getInfoAsync(fileUri);
      if (info.exists) {
        await fileSystem.writeAsStringAsync(fileUri, '');
      }
    },

    async getSize(): Promise<number> {
      if (!baseDir) return 0;
      const info = await fileSystem.getInfoAsync(fileUri);
      return info.exists ? (info.size ?? 0) : 0;
    },

    async rotate(backupFileName: string): Promise<void> {
      if (!baseDir) return;
      const backupUri = `${baseDir}${backupFileName}`;
      const backupInfo = await fileSystem.getInfoAsync(backupUri);
      if (backupInfo.exists) {
        await fileSystem.deleteAsync(backupUri, { idempotent: true });
      }
      const currentInfo = await fileSystem.getInfoAsync(fileUri);
      if (currentInfo.exists) {
        await fileSystem.moveAsync({ from: fileUri, to: backupUri });
      }
      await fileSystem.writeAsStringAsync(fileUri, '');
    },

    async getFileUri(): Promise<string | null> {
      if (!baseDir) return null;
      const info = await fileSystem.getInfoAsync(fileUri);
      return info.exists ? fileUri : null;
    },
  };
}
