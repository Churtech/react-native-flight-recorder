import React, {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useMemo,
  useState,
} from 'react';
import type { FlightRecorderPlatformAdapters } from '../adapters/types';
import { FlightRecorder } from '../core/flight-recorder';
import type { FlightRecorderIcons } from '../models/flight-recorder-icons';
import type { FlightRecorderStrings } from '../models/flight-recorder-strings';
import type { FlightRecorderTheme } from '../models/flight-recorder-theme';
import type { FlightLogStorage } from '../storage/flight-log-storage';
import { FlightRecorderModal } from './flight-recorder-modal';

export interface FlightRecorderViewerOverrides {
  theme?: Partial<FlightRecorderTheme>;
  strings?: Partial<FlightRecorderStrings>;
  icons?: FlightRecorderIcons;
  platformAdapters?: FlightRecorderPlatformAdapters;
}

export interface FlightRecorderViewerContextValue {
  isOpen: boolean;
  openViewer: (overrides?: FlightRecorderViewerOverrides) => void;
  closeViewer: () => void;
}

const FlightRecorderViewerContext =
  createContext<FlightRecorderViewerContextValue | null>(null);

export interface FlightRecorderProviderProps {
  children: ReactNode;
  storage?: FlightLogStorage;
  theme?: Partial<FlightRecorderTheme>;
  strings?: Partial<FlightRecorderStrings>;
  icons?: FlightRecorderIcons;
  platformAdapters?: FlightRecorderPlatformAdapters;
}

/**
 * Optional root provider that enables opening the FlightRecorderModal
 * imperatively from anywhere in your React tree via `useFlightRecorderViewer()`.
 */
export function FlightRecorderProvider({
  children,
  storage = FlightRecorder.instance.storage,
  theme,
  strings,
  icons,
  platformAdapters,
}: FlightRecorderProviderProps): React.JSX.Element {
  const [visible, setVisible] = useState(false);
  const [overrides, setOverrides] = useState<FlightRecorderViewerOverrides>({});

  const openViewer = useCallback((nextOverrides?: FlightRecorderViewerOverrides) => {
    setOverrides(nextOverrides ?? {});
    setVisible(true);
  }, []);

  const closeViewer = useCallback(() => {
    setVisible(false);
  }, []);

  const value = useMemo<FlightRecorderViewerContextValue>(
    () => ({
      isOpen: visible,
      openViewer,
      closeViewer,
    }),
    [visible, openViewer, closeViewer],
  );

  return (
    <FlightRecorderViewerContext.Provider value={value}>
      {children}
      <FlightRecorderModal
        visible={visible}
        onClose={closeViewer}
        storage={storage}
        theme={overrides.theme ?? theme}
        strings={overrides.strings ?? strings}
        icons={overrides.icons ?? icons}
        platformAdapters={overrides.platformAdapters ?? platformAdapters}
      />
    </FlightRecorderViewerContext.Provider>
  );
}

export function useFlightRecorderViewer(): FlightRecorderViewerContextValue {
  const ctx = useContext(FlightRecorderViewerContext);
  if (!ctx) {
    throw new Error(
      'useFlightRecorderViewer must be used within a FlightRecorderProvider.',
    );
  }
  return ctx;
}
