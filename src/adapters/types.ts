export interface FlightRecorderStorageAdapter {
  /** Read all persisted logs as a single newline-delimited string, or null if none exist. */
  read(): Promise<string | null>;
  /** Append a single formatted log line (without trailing newline; adapter ensures line separation). */
  append(formattedEntry: string): Promise<void>;
  /** Replace the entire persisted log content (used by key-value stores such as Web localStorage or AsyncStorage). */
  write?(content: string): Promise<void>;
  /** Clear persisted logs. */
  clear(): Promise<void>;
  /** Return the current persisted size in bytes, used to trigger file rotation. */
  getSize?(): Promise<number>;
  /** Rotate the active log file to the given backup filename (e.g. `flight_recorder.log.old.log`). */
  rotate?(backupFileName: string): Promise<void>;
  /** Optional file URI/path when backed by a real file on disk (used by file share adapters). */
  getFileUri?(): Promise<string | null>;
}

export interface FlightRecorderClipboardAdapter {
  copy(text: string): Promise<void> | void;
}

export interface FlightRecorderSharePayload {
  message: string;
  title?: string;
  fileUri?: string | null;
}

export interface FlightRecorderShareAdapter {
  share(payload: FlightRecorderSharePayload): Promise<void>;
}

export type FlightRecorderHapticStyle = 'light' | 'medium' | 'heavy';

export interface FlightRecorderHapticsAdapter {
  impact(style?: FlightRecorderHapticStyle): Promise<void> | void;
}

export interface FlightRecorderPlatformAdapters {
  clipboard?: FlightRecorderClipboardAdapter;
  share?: FlightRecorderShareAdapter;
  haptics?: FlightRecorderHapticsAdapter;
}
