import { Share, Vibration } from 'react-native';
import type {
  FlightRecorderClipboardAdapter,
  FlightRecorderHapticsAdapter,
  FlightRecorderHapticStyle,
  FlightRecorderPlatformAdapters,
  FlightRecorderShareAdapter,
  FlightRecorderSharePayload,
} from './types';

/**
 * Default clipboard adapter: uses `navigator.clipboard.writeText` on Web.
 * On native, inject `createExpoClipboardAdapter` or `createRnClipboardAdapter`.
 */
export const defaultClipboardAdapter: FlightRecorderClipboardAdapter = {
  async copy(text: string): Promise<void> {
    const nav = (
      globalThis as unknown as {
        navigator?: { clipboard?: { writeText?: (value: string) => Promise<void> } };
      }
    ).navigator;
    if (nav?.clipboard?.writeText) {
      await nav.clipboard.writeText(text);
    }
  },
};

/**
 * Default share adapter: uses React Native's built-in `Share.share`,
 * which works out of the box on Expo, Bare React Native (iOS & Android), and Web.
 */
export const defaultShareAdapter: FlightRecorderShareAdapter = {
  async share(payload: FlightRecorderSharePayload): Promise<void> {
    await Share.share({
      title: payload.title,
      message: payload.message,
      url: payload.fileUri ?? undefined,
    });
  },
};

/**
 * Default haptics adapter: uses React Native's built-in `Vibration.vibrate`
 * with short tactile durations so zero extra native modules are required.
 */
export const defaultHapticsAdapter: FlightRecorderHapticsAdapter = {
  impact(style: FlightRecorderHapticStyle = 'heavy'): void {
    try {
      const duration = style === 'light' ? 10 : style === 'medium' ? 20 : 35;
      Vibration.vibrate(duration);
    } catch {
      // Ignore vibration failures on simulators or web
    }
  },
};

export function resolvePlatformAdapters(
  adapters?: FlightRecorderPlatformAdapters,
): Required<FlightRecorderPlatformAdapters> {
  return {
    clipboard: adapters?.clipboard ?? defaultClipboardAdapter,
    share: adapters?.share ?? defaultShareAdapter,
    haptics: adapters?.haptics ?? defaultHapticsAdapter,
  };
}

/**
 * Adapter factory for `expo-clipboard`.
 */
export function createExpoClipboardAdapter(expoClipboard: {
  setStringAsync(text: string): Promise<unknown>;
}): FlightRecorderClipboardAdapter {
  return {
    async copy(text: string): Promise<void> {
      await expoClipboard.setStringAsync(text);
    },
  };
}

/**
 * Adapter factory for `@react-native-clipboard/clipboard`.
 */
export function createRnClipboardAdapter(rnClipboard: {
  setString(text: string): void;
}): FlightRecorderClipboardAdapter {
  return {
    copy(text: string): void {
      rnClipboard.setString(text);
    },
  };
}

/**
 * Adapter factory for `expo-sharing` (falls back to built-in RN Share if no file URI exists).
 */
export function createExpoSharingAdapter(expoSharing: {
  isAvailableAsync(): Promise<boolean>;
  shareAsync(
    url: string,
    options?: { dialogTitle?: string; mimeType?: string },
  ): Promise<void>;
}): FlightRecorderShareAdapter {
  return {
    async share(payload: FlightRecorderSharePayload): Promise<void> {
      if (payload.fileUri && (await expoSharing.isAvailableAsync())) {
        await expoSharing.shareAsync(payload.fileUri, {
          dialogTitle: payload.title,
          mimeType: 'text/plain',
        });
        return;
      }
      await defaultShareAdapter.share(payload);
    },
  };
}

/**
 * Adapter factory for `expo-haptics`.
 */
export function createExpoHapticsAdapter(expoHaptics: {
  impactAsync(style?: string): Promise<void>;
  ImpactFeedbackStyle?: { Light: string; Medium: string; Heavy: string };
}): FlightRecorderHapticsAdapter {
  return {
    async impact(style: FlightRecorderHapticStyle = 'heavy'): Promise<void> {
      const styles = expoHaptics.ImpactFeedbackStyle;
      const mapped =
        style === 'light'
          ? (styles?.Light ?? 'light')
          : style === 'medium'
            ? (styles?.Medium ?? 'medium')
            : (styles?.Heavy ?? 'heavy');
      await expoHaptics.impactAsync(mapped);
    },
  };
}
