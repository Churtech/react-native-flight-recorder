import React, { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleProp, ViewStyle } from 'react-native';
import { resolvePlatformAdapters } from '../adapters/platform-adapters';
import type { FlightRecorderPlatformAdapters } from '../adapters/types';
import { FlightRecorder } from '../core/flight-recorder';
import type { FlightRecorderIcons } from '../models/flight-recorder-icons';
import type { FlightRecorderStrings } from '../models/flight-recorder-strings';
import type { FlightRecorderTheme } from '../models/flight-recorder-theme';
import type { FlightLogStorage } from '../storage/flight-log-storage';
import { FlightRecorderModal } from './flight-recorder-modal';

export type FlightRecorderTriggerMode = 'longPress' | 'doubleTap' | 'multiTap';

export interface FlightRecorderTriggerProps {
  children: ReactNode;
  mode?: FlightRecorderTriggerMode;
  requiredTaps?: number;
  multiTapWindowMs?: number;
  doubleTapWindowMs?: number;
  enableHaptics?: boolean;
  onCustomTrigger?: () => void;
  storage?: FlightLogStorage;
  theme?: Partial<FlightRecorderTheme>;
  strings?: Partial<FlightRecorderStrings>;
  icons?: FlightRecorderIcons;
  platformAdapters?: FlightRecorderPlatformAdapters;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Wraps any React Native component to secretly open the FlightRecorderModal
 * via long-press, double-tap, or N consecutive taps within a sliding window.
 */
export function FlightRecorderTrigger({
  children,
  mode = 'longPress',
  requiredTaps = 5,
  multiTapWindowMs = 2500,
  doubleTapWindowMs = 350,
  enableHaptics = true,
  onCustomTrigger,
  storage = FlightRecorder.instance.storage,
  theme,
  strings,
  icons,
  platformAdapters,
  style,
  testID = 'flight-recorder-trigger',
}: FlightRecorderTriggerProps): React.JSX.Element {
  const [modalVisible, setModalVisible] = useState(false);
  const tapCountRef = useRef(0);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const adapters = useMemo(
    () =>
      resolvePlatformAdapters(
        platformAdapters ?? storage.options.platformAdapters,
      ),
    [platformAdapters, storage.options.platformAdapters],
  );

  useEffect(() => {
    return () => {
      if (resetTimerRef.current) {
        clearTimeout(resetTimerRef.current);
      }
    };
  }, []);

  const triggerAction = useCallback(() => {
    if (enableHaptics) {
      void adapters.haptics.impact('heavy');
    }
    if (onCustomTrigger) {
      onCustomTrigger();
    } else {
      setModalVisible(true);
    }
  }, [enableHaptics, adapters, onCustomTrigger]);

  const handlePress = useCallback(() => {
    if (mode !== 'multiTap' && mode !== 'doubleTap') {
      return;
    }

    const targetTaps = mode === 'doubleTap' ? 2 : requiredTaps;
    const windowMs =
      mode === 'doubleTap' ? doubleTapWindowMs : multiTapWindowMs;

    tapCountRef.current += 1;
    if (resetTimerRef.current) {
      clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }

    if (tapCountRef.current >= targetTaps) {
      tapCountRef.current = 0;
      triggerAction();
      return;
    }

    resetTimerRef.current = setTimeout(() => {
      tapCountRef.current = 0;
      resetTimerRef.current = null;
    }, windowMs);
  }, [mode, requiredTaps, multiTapWindowMs, doubleTapWindowMs, triggerAction]);

  const handleLongPress = useCallback(() => {
    if (mode === 'longPress') {
      triggerAction();
    }
  }, [mode, triggerAction]);

  return (
    <>
      <Pressable
        testID={testID}
        style={style}
        onPress={mode === 'longPress' ? undefined : handlePress}
        onLongPress={mode === 'longPress' ? handleLongPress : undefined}
      >
        {children}
      </Pressable>

      {!onCustomTrigger ? (
        <FlightRecorderModal
          visible={modalVisible}
          onClose={() => setModalVisible(false)}
          storage={storage}
          theme={theme}
          strings={strings}
          icons={icons}
          platformAdapters={platformAdapters}
        />
      ) : null}
    </>
  );
}
