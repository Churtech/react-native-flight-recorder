import React from 'react';
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Text } from 'react-native';
import {
  FlightLogStorage,
  FlightRecorder,
  FlightRecorderErrorBoundary,
  FlightRecorderModal,
  FlightRecorderTrigger,
} from '../src';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

describe('FlightRecorderTrigger', () => {
  it('fires onCustomTrigger on longPress', () => {
    const onTrigger = vi.fn();
    let tree!: ReactTestRenderer;

    act(() => {
      tree = create(
        <FlightRecorderTrigger mode="longPress" onCustomTrigger={onTrigger}>
          <Text>Version 1.0.0</Text>
        </FlightRecorderTrigger>,
      );
    });

    const pressable = tree.root.findByProps({
      testID: 'flight-recorder-trigger',
    });

    act(() => {
      pressable.props.onLongPress();
    });

    expect(onTrigger).toHaveBeenCalledTimes(1);
    act(() => tree.unmount());
  });

  it('fires onCustomTrigger only on the Nth tap in multiTap mode', () => {
    const onTrigger = vi.fn();
    let tree!: ReactTestRenderer;

    act(() => {
      tree = create(
        <FlightRecorderTrigger
          mode="multiTap"
          requiredTaps={3}
          onCustomTrigger={onTrigger}
        >
          <Text>Tap me</Text>
        </FlightRecorderTrigger>,
      );
    });

    const pressable = tree.root.findByProps({
      testID: 'flight-recorder-trigger',
    });

    act(() => {
      pressable.props.onPress();
      pressable.props.onPress();
    });
    expect(onTrigger).not.toHaveBeenCalled();

    act(() => {
      pressable.props.onPress();
    });
    expect(onTrigger).toHaveBeenCalledTimes(1);
    act(() => tree.unmount());
  });
});

describe('FlightRecorderModal', () => {
  it('copies filtered logs and displays the feedback toast pill', async () => {
    const storage = new FlightLogStorage({ enableFilePersistence: false });
    storage.addEntry({
      id: '1',
      timestamp: new Date('2026-01-01T12:00:00.000Z'),
      level: 'info',
      tag: 'APP',
      message: 'App booted',
    });

    const copySpy = vi.fn();
    const hapticSpy = vi.fn();
    let tree!: ReactTestRenderer;

    act(() => {
      tree = create(
        <FlightRecorderModal
          visible
          onClose={vi.fn()}
          storage={storage}
          platformAdapters={{
            clipboard: { copy: copySpy },
            haptics: { impact: hapticSpy },
          }}
        />,
      );
    });

    const copyBtn = tree.root.findByProps({
      testID: 'flight-recorder-copy-btn',
    });

    await act(async () => {
      await copyBtn.props.onPress();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copySpy.mock.calls[0]?.[0]).toContain('App booted');
    expect(hapticSpy).toHaveBeenCalledWith('light');

    const toast = tree.root.findByProps({ testID: 'flight-recorder-toast' });
    expect(toast).toBeDefined();

    act(() => tree.unmount());
  });

  it('renders custom icons when provided via FlightRecorderIcons', () => {
    const storage = new FlightLogStorage({ enableFilePersistence: false });
    let tree!: ReactTestRenderer;

    act(() => {
      tree = create(
        <FlightRecorderModal
          visible
          onClose={vi.fn()}
          storage={storage}
          icons={{
            terminal: <Text testID="custom-terminal">T</Text>,
            close: <Text testID="custom-close">X</Text>,
            search: <Text testID="custom-search">S</Text>,
            delete: <Text testID="custom-delete">D</Text>,
            copy: <Text testID="custom-copy">C</Text>,
            export: <Text testID="custom-export">E</Text>,
          }}
        />,
      );
    });

    expect(tree.root.findByProps({ testID: 'custom-terminal' })).toBeDefined();
    expect(tree.root.findByProps({ testID: 'custom-close' })).toBeDefined();
    expect(tree.root.findByProps({ testID: 'custom-search' })).toBeDefined();
    expect(tree.root.findByProps({ testID: 'custom-delete' })).toBeDefined();
    expect(tree.root.findByProps({ testID: 'custom-copy' })).toBeDefined();
    expect(tree.root.findByProps({ testID: 'custom-export' })).toBeDefined();

    act(() => tree.unmount());
  });
});

describe('FlightRecorderErrorBoundary', () => {
  afterEach(() => {
    FlightRecorder.instance.resetForTesting();
  });

  it('captures React render errors into FlightRecorder under REACT_ERROR tag', async () => {
    await FlightRecorder.instance.init({ enableFilePersistence: false });
    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);

    function Boom(): React.JSX.Element {
      throw new Error('Render explosion');
    }

    let tree!: ReactTestRenderer;
    try {
      act(() => {
        tree = create(
          <FlightRecorderErrorBoundary fallback={<Text>Fallback UI</Text>}>
            <Boom />
          </FlightRecorderErrorBoundary>,
        );
      });

      const logs = FlightRecorder.instance.getLogs({ filterTag: 'REACT_ERROR' });
      expect(logs).toHaveLength(1);
      expect(logs[0]?.level).toBe('error');
      expect(logs[0]?.message).toBe('Render explosion');
    } finally {
      consoleErrorSpy.mockRestore();
      act(() => tree?.unmount());
    }
  });
});
