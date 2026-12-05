import type { FlightRecorderStorageAdapter } from '../adapters/types';
import {
  createWebLocalStorageAdapter,
  isWebLocalStorageAvailable,
} from '../adapters/web-local-storage-adapter';
import {
  FlightLogEntry,
  formatFlightLogEntry,
} from '../models/flight-log-entry';
import type { FlightLogLevel } from '../models/flight-log-level';
import {
  FlightRecorderOptions,
  ResolvedFlightRecorderOptions,
  resolveFlightRecorderOptions,
} from '../models/flight-recorder-options';

export interface FlightLogFilter {
  filterLevel?: FlightLogLevel | null;
  filterTag?: string | null;
  searchQuery?: string | null;
}

export type FlightLogCountListener = (count: number) => void;

let entrySequence = 0;

export function createFlightLogEntryId(): string {
  entrySequence += 1;
  return `${Date.now()}-${entrySequence}`;
}

export class FlightLogStorage {
  readonly options: ResolvedFlightRecorderOptions;

  private readonly inMemoryLogs: FlightLogEntry[] = [];
  private readonly listeners = new Set<FlightLogCountListener>();
  private adapter: FlightRecorderStorageAdapter | null = null;
  private initialized = false;
  private writeQueue: Promise<void> = Promise.resolve();

  constructor(options?: FlightRecorderOptions) {
    this.options = resolveFlightRecorderOptions(options);
  }

  get count(): number {
    return this.inMemoryLogs.length;
  }

  get isInitialized(): boolean {
    return this.initialized;
  }

  subscribe(listener: FlightLogCountListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  async init(): Promise<void> {
    if (this.initialized) {
      return;
    }
    this.initialized = true;

    if (!this.options.enableFilePersistence) {
      return;
    }

    if (this.options.storageAdapter) {
      this.adapter = this.options.storageAdapter;
    } else if (isWebLocalStorageAvailable()) {
      this.adapter = createWebLocalStorageAdapter();
    }

    if (!this.adapter) {
      return;
    }

    try {
      const content = await this.adapter.read();
      if (content && content.trim().length > 0) {
        this.hydrateFromText(content);
      }
    } catch (error) {
      if (this.options.echoToConsole) {
        console.warn('[FlightRecorder] Failed to initialize log storage:', error);
      }
    }
  }

  addEntry(entry: FlightLogEntry): void {
    this.inMemoryLogs.push(entry);
    if (this.inMemoryLogs.length > this.options.maxInMemoryLogs) {
      this.inMemoryLogs.shift();
    }

    this.notifyListeners();

    if (this.options.enableFilePersistence && this.adapter) {
      const formatted = formatFlightLogEntry(entry);
      const snapshot = this.getLogsAsString();
      this.enqueuePersistence(() => this.persistEntry(formatted, snapshot));
    }

    if (this.options.echoToConsole) {
      console.log(formatFlightLogEntry(entry));
    }
  }

  getLogs(filter: FlightLogFilter = {}): FlightLogEntry[] {
    const { filterLevel, filterTag, searchQuery } = filter;
    const normalizedQuery =
      searchQuery && searchQuery.trim().length > 0
        ? searchQuery.toLowerCase()
        : null;

    return this.inMemoryLogs.filter((entry) => {
      if (filterLevel && entry.level !== filterLevel) {
        return false;
      }
      if (filterTag && filterTag.length > 0 && entry.tag !== filterTag) {
        return false;
      }
      if (normalizedQuery) {
        const messageMatch = entry.message
          .toLowerCase()
          .includes(normalizedQuery);
        const tagMatch =
          entry.tag?.toLowerCase().includes(normalizedQuery) ?? false;
        const errorMatch =
          entry.error !== undefined && entry.error !== null
            ? String(entry.error).toLowerCase().includes(normalizedQuery)
            : false;

        if (!messageMatch && !tagMatch && !errorMatch) {
          return false;
        }
      }
      return true;
    });
  }

  getLogsAsString(filter: FlightLogFilter = {}): string {
    return this.getLogs(filter)
      .map((entry) => formatFlightLogEntry(entry))
      .join('\n');
  }

  async clearLogs(): Promise<void> {
    this.inMemoryLogs.length = 0;
    this.notifyListeners();

    if (this.adapter) {
      this.enqueuePersistence(async () => {
        try {
          await this.adapter?.clear();
        } catch {
          // Ignore persistence clear failures
        }
      });
      await this.writeQueue;
    }
  }

  async flush(): Promise<void> {
    await this.writeQueue;
  }

  async getLogFileUri(): Promise<string | null> {
    await this.writeQueue;
    if (!this.adapter?.getFileUri) {
      return null;
    }
    try {
      return await this.adapter.getFileUri();
    } catch {
      return null;
    }
  }

  private notifyListeners(): void {
    const currentCount = this.inMemoryLogs.length;
    for (const listener of this.listeners) {
      try {
        listener(currentCount);
      } catch {
        // Isolate subscriber errors
      }
    }
  }

  private enqueuePersistence(task: () => Promise<void>): void {
    this.writeQueue = this.writeQueue.then(task, task);
  }

  private async persistEntry(
    formattedEntry: string,
    fullSnapshot: string,
  ): Promise<void> {
    if (!this.adapter) {
      return;
    }

    try {
      // File-based adapters support getSize + rotate + append
      if (this.adapter.getSize && this.adapter.rotate) {
        const currentSize = await this.adapter.getSize();
        if (currentSize > this.options.maxFileSizeBytes) {
          await this.adapter.rotate(`${this.options.logFileName}.old.log`);
        }
        await this.adapter.append(formattedEntry);
        return;
      }

      // Key-value adapters (Web localStorage, AsyncStorage) write the bounded snapshot
      if (this.adapter.write) {
        await this.adapter.write(fullSnapshot);
        return;
      }

      await this.adapter.append(formattedEntry);
    } catch {
      // Silently ignore disk/storage write failures to avoid recursive logging
    }
  }

  private hydrateFromText(content: string): void {
    const lines = content.split(/\r?\n/);
    for (const rawLine of lines) {
      if (rawLine.trim().length === 0) {
        continue;
      }
      this.inMemoryLogs.push(this.parseLineToEntry(rawLine));
    }

    if (this.inMemoryLogs.length > this.options.maxInMemoryLogs) {
      const overflow = this.inMemoryLogs.length - this.options.maxInMemoryLogs;
      this.inMemoryLogs.splice(0, overflow);
    }

    this.notifyListeners();
  }

  private parseLineToEntry(line: string): FlightLogEntry {
    let level: FlightLogLevel = 'info';
    if (line.includes('[WARN]')) {
      level = 'warning';
    } else if (line.includes('[ERROR]')) {
      level = 'error';
    } else if (line.includes('[DEBUG]')) {
      level = 'debug';
    }

    return {
      id: createFlightLogEntryId(),
      timestamp: new Date(),
      level,
      message: line,
    };
  }
}
