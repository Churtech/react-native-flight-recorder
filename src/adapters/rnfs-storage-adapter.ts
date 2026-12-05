import type { FlightRecorderStorageAdapter } from './types';

/**
 * Structural interface matching `react-native-fs` or `@dr.pogodin/react-native-fs`
 * so Bare React Native apps can inject RNFS with zero hard dependency.
 */
export interface RnfsLike {
  DocumentDirectoryPath: string;
  exists(filepath: string): Promise<boolean>;
  readFile(filepath: string, encoding?: string): Promise<string>;
  writeFile(
    filepath: string,
    contents: string,
    encoding?: string,
  ): Promise<void>;
  appendFile(
    filepath: string,
    contents: string,
    encoding?: string,
  ): Promise<void>;
  stat(filepath: string): Promise<{ size: number | string }>;
  unlink(filepath: string): Promise<void>;
  moveFile(filepath: string, destPath: string): Promise<void>;
}

export interface RnfsStorageAdapterOptions {
  fileName?: string;
  baseDirectory?: string;
}

/**
 * Creates a rotating file storage adapter backed by `react-native-fs`.
 */
export function createRnfsStorageAdapter(
  rnfs: RnfsLike,
  options: RnfsStorageAdapterOptions = {},
): FlightRecorderStorageAdapter {
  const fileName = options.fileName ?? 'flight_recorder.log';
  const baseDir = (options.baseDirectory ?? rnfs.DocumentDirectoryPath).replace(
    /\/+$/,
    '',
  );
  const filePath = `${baseDir}/${fileName}`;

  return {
    async read(): Promise<string | null> {
      const exists = await rnfs.exists(filePath);
      if (!exists) {
        await rnfs.writeFile(filePath, '', 'utf8');
        return '';
      }
      return rnfs.readFile(filePath, 'utf8');
    },

    async append(formattedEntry: string): Promise<void> {
      const exists = await rnfs.exists(filePath);
      if (!exists) {
        await rnfs.writeFile(filePath, `${formattedEntry}\n`, 'utf8');
        return;
      }
      await rnfs.appendFile(filePath, `${formattedEntry}\n`, 'utf8');
    },

    async write(content: string): Promise<void> {
      await rnfs.writeFile(filePath, content, 'utf8');
    },

    async clear(): Promise<void> {
      const exists = await rnfs.exists(filePath);
      if (exists) {
        await rnfs.writeFile(filePath, '', 'utf8');
      }
    },

    async getSize(): Promise<number> {
      const exists = await rnfs.exists(filePath);
      if (!exists) return 0;
      const stats = await rnfs.stat(filePath);
      return Number(stats.size) || 0;
    },

    async rotate(backupFileName: string): Promise<void> {
      const backupPath = `${baseDir}/${backupFileName}`;
      if (await rnfs.exists(backupPath)) {
        await rnfs.unlink(backupPath);
      }
      if (await rnfs.exists(filePath)) {
        await rnfs.moveFile(filePath, backupPath);
      }
      await rnfs.writeFile(filePath, '', 'utf8');
    },

    async getFileUri(): Promise<string | null> {
      const exists = await rnfs.exists(filePath);
      if (!exists) return null;
      return filePath.startsWith('file://') ? filePath : `file://${filePath}`;
    },
  };
}
