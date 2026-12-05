import React, { useEffect, useState } from 'react';
import {
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as Clipboard from 'expo-clipboard';
import * as FileSystem from 'expo-file-system';
import * as Haptics from 'expo-haptics';
import * as Sharing from 'expo-sharing';
import {
  createDarkConsoleFlightRecorderTheme,
  createExpoClipboardAdapter,
  createExpoFileSystemAdapter,
  createExpoHapticsAdapter,
  createExpoSharingAdapter,
  createFlightRecorderFetch,
  createSpanishFlightRecorderStrings,
  DEFAULT_FLIGHT_RECORDER_STRINGS,
  DEFAULT_FLIGHT_RECORDER_THEME,
  FlightRecorder,
  FlightRecorderErrorBoundary,
  FlightRecorderProvider,
  FlightRecorderTrigger,
  useFlightRecorderViewer,
} from 'react-native-flight-recorder';

const recordedFetch = createFlightRecorderFetch();

function CrashTrigger({ shouldCrash }: { shouldCrash: boolean }) {
  if (shouldCrash) {
    throw new Error('Simulated React component crash');
  }
  return null;
}

function DemoScreen({
  useDarkTheme,
  useSpanish,
  onToggleTheme,
  onToggleLanguage,
}: {
  useDarkTheme: boolean;
  useSpanish: boolean;
  onToggleTheme: () => void;
  onToggleLanguage: () => void;
}) {
  const { openViewer } = useFlightRecorderViewer();
  const [logCount, setLogCount] = useState(FlightRecorder.instance.logCount);
  const [triggerCrash, setTriggerCrash] = useState(false);

  useEffect(() => {
    setLogCount(FlightRecorder.instance.logCount);
    return FlightRecorder.instance.subscribe(setLogCount);
  }, []);

  const theme = useDarkTheme
    ? createDarkConsoleFlightRecorderTheme()
    : DEFAULT_FLIGHT_RECORDER_THEME;
  const strings = useSpanish
    ? createSpanishFlightRecorderStrings()
    : DEFAULT_FLIGHT_RECORDER_STRINGS;

  const logInfo = () => {
    FlightRecorder.instance.info('User navigated to checkout screen', {
      tag: 'NAVIGATION',
      metadata: { screen: 'Checkout', cartItems: 3 },
    });
  };

  const logDebug = () => {
    FlightRecorder.instance.debug('Hydrating product cache from memory', {
      tag: 'CACHE',
      metadata: { keys: 18, hitRate: 0.94 },
    });
  };

  const logWarn = () => {
    FlightRecorder.instance.warn('Payment gateway latency above threshold', {
      tag: 'PAYMENTS',
      metadata: { latencyMs: 1420, thresholdMs: 1000 },
    });
  };

  const logError = () => {
    try {
      throw new Error('Payment authorization declined (code 51)');
    } catch (error) {
      FlightRecorder.instance.error('Failed to process card payment', {
        tag: 'PAYMENTS',
        error,
        metadata: { attempt: 2 },
      });
    }
  };

  const logHttpSuccess = () => {
    FlightRecorder.instance.logHttp({
      method: 'POST',
      url: 'https://api.example.com/v1/auth/login',
      statusCode: 200,
      durationMs: 184,
      requestHeaders: {
        Authorization: 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9',
        'Content-Type': 'application/json',
      },
      requestBody: {
        email: 'demo@example.com',
        password: 'superSecretPassword123',
      },
      responseBody: {
        userId: 'usr_987',
        access_token: 'tok_live_secret_value',
      },
    });
  };

  const logHttpFailure = () => {
    FlightRecorder.instance.logHttp({
      method: 'GET',
      url: 'https://api.example.com/v1/orders/40499',
      statusCode: 500,
      durationMs: 912,
      responseBody: { error: 'Internal Server Error', traceId: 'tr_abc123' },
    });
  };

  const runLiveFetch = async () => {
    try {
      await recordedFetch('https://jsonplaceholder.typicode.com/todos/1');
    } catch {
      // Failure is already captured by createFlightRecorderFetch
    }
  };

  return (
    <SafeAreaView
      style={[
        styles.container,
        { backgroundColor: useDarkTheme ? '#0F1115' : '#F8FAFC' },
      ]}
    >
      <StatusBar style={useDarkTheme ? 'light' : 'dark'} />
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Multi-tap secret trigger on header badge */}
        <FlightRecorderTrigger
          mode="multiTap"
          requiredTaps={5}
          theme={theme}
          strings={strings}
        >
          <View
            style={[
              styles.heroCard,
              {
                backgroundColor: useDarkTheme ? '#181C24' : '#FFFFFF',
                borderColor: useDarkTheme ? '#2A303C' : '#E2E8F0',
              },
            ]}
          >
            <Text
              style={[
                styles.heroTitle,
                { color: useDarkTheme ? '#F8FAFC' : '#0F172A' },
              ]}
            >
              Flight Recorder Demo
            </Text>
            <Text
              style={[
                styles.heroSubtitle,
                { color: useDarkTheme ? '#94A3B8' : '#475569' },
              ]}
            >
              Tap this card 5 times to open via multiTap trigger
            </Text>
            <View style={styles.counterBadge}>
              <Text style={styles.counterBadgeText}>
                Buffered logs: {logCount}
              </Text>
            </View>
          </View>
        </FlightRecorderTrigger>

        {/* Preferences */}
        <View style={styles.row}>
          <Pressable style={styles.toggleBtn} onPress={onToggleTheme}>
            <Text style={styles.toggleBtnText}>
              Theme: {useDarkTheme ? 'Dark Console' : 'Light'}
            </Text>
          </Pressable>
          <Pressable style={styles.toggleBtn} onPress={onToggleLanguage}>
            <Text style={styles.toggleBtnText}>
              Lang: {useSpanish ? 'Español' : 'English'}
            </Text>
          </Pressable>
        </View>

        {/* Log Generators */}
        <Text
          style={[
            styles.sectionTitle,
            { color: useDarkTheme ? '#CBD5E1' : '#334155' },
          ]}
        >
          Generate Diagnostic Events
        </Text>

        <View style={styles.grid}>
          <ActionButton label="Log Info" color="#1E88E5" onPress={logInfo} />
          <ActionButton label="Log Debug" color="#607D8B" onPress={logDebug} />
          <ActionButton label="Log Warning" color="#FB8C00" onPress={logWarn} />
          <ActionButton
            label="Log Error + Stack"
            color="#E53935"
            onPress={logError}
          />
          <ActionButton
            label="HTTP 200 (Redacted)"
            color="#00897B"
            onPress={logHttpSuccess}
          />
          <ActionButton
            label="HTTP 500 Failure"
            color="#D81B60"
            onPress={logHttpFailure}
          />
          <ActionButton
            label="Live fetch() Call"
            color="#3949AB"
            onPress={() => void runLiveFetch()}
          />
          <ActionButton
            label="Trigger ErrorBoundary"
            color="#8E24AA"
            onPress={() => setTriggerCrash(true)}
          />
        </View>

        {/* ErrorBoundary demo */}
        <FlightRecorderErrorBoundary
          fallback={(error, reset) => (
            <View style={styles.crashFallback}>
              <Text style={styles.crashFallbackText}>
                Caught by ErrorBoundary: {error.message}
              </Text>
              <Pressable
                style={styles.resetBtn}
                onPress={() => {
                  setTriggerCrash(false);
                  reset();
                }}
              >
                <Text style={styles.resetBtnText}>Recover Component</Text>
              </Pressable>
            </View>
          )}
        >
          <CrashTrigger shouldCrash={triggerCrash} />
        </FlightRecorderErrorBoundary>

        {/* Imperative viewer button */}
        <Pressable
          style={styles.primaryButton}
          onPress={() => openViewer({ theme, strings })}
        >
          <Text style={styles.primaryButtonText}>
            Open Diagnostic Viewer Manually
          </Text>
        </Pressable>

        {/* Long-press secret trigger on footer version label */}
        <FlightRecorderTrigger
          mode="longPress"
          theme={theme}
          strings={strings}
        >
          <View style={styles.versionFooter}>
            <Text
              style={[
                styles.versionText,
                { color: useDarkTheme ? '#64748B' : '#64748B' },
              ]}
            >
              Version 1.2.0 (Build 45) — Long-press here to open Blackbox
            </Text>
          </View>
        </FlightRecorderTrigger>
      </ScrollView>
    </SafeAreaView>
  );
}

function ActionButton({
  label,
  color,
  onPress,
}: {
  label: string;
  color: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      style={[styles.actionBtn, { backgroundColor: color }]}
      onPress={onPress}
    >
      <Text style={styles.actionBtnText}>{label}</Text>
    </Pressable>
  );
}

export default function App() {
  const [ready, setReady] = useState(false);
  const [useDarkTheme, setUseDarkTheme] = useState(true);
  const [useSpanish, setUseSpanish] = useState(false);

  useEffect(() => {
    let mounted = true;

    async function bootstrap() {
      await FlightRecorder.instance.init({
        maxInMemoryLogs: 500,
        enableFilePersistence: true,
        maxFileSizeBytes: 2 * 1024 * 1024,
        sanitizeSecrets: true,
        attachErrorHooks: true,
        storageAdapter:
          Platform.OS === 'web'
            ? undefined
            : createExpoFileSystemAdapter(FileSystem),
        platformAdapters: {
          clipboard: createExpoClipboardAdapter(Clipboard),
          share: createExpoSharingAdapter(Sharing),
          haptics: createExpoHapticsAdapter(Haptics),
        },
      });

      FlightRecorder.instance.setDiagnosticHeader({
        appName: 'FlightRecorderExample',
        appVersion: '1.2.0',
        buildNumber: '45',
        osVersion: `${Platform.OS} ${String(Platform.Version)}`,
        customFields: {
          Runtime: 'Expo',
        },
      });

      if (mounted) {
        setReady(true);
      }
    }

    void bootstrap();
    return () => {
      mounted = false;
    };
  }, []);

  if (!ready) {
    return null;
  }

  return (
    <FlightRecorderProvider
      theme={
        useDarkTheme
          ? createDarkConsoleFlightRecorderTheme()
          : DEFAULT_FLIGHT_RECORDER_THEME
      }
      strings={
        useSpanish
          ? createSpanishFlightRecorderStrings()
          : DEFAULT_FLIGHT_RECORDER_STRINGS
      }
    >
      <DemoScreen
        useDarkTheme={useDarkTheme}
        useSpanish={useSpanish}
        onToggleTheme={() => setUseDarkTheme((v) => !v)}
        onToggleLanguage={() => setUseSpanish((v) => !v)}
      />
    </FlightRecorderProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
    gap: 16,
  },
  heroCard: {
    padding: 20,
    borderRadius: 16,
    borderWidth: 1,
    gap: 6,
  },
  heroTitle: {
    fontSize: 22,
    fontWeight: '700',
  },
  heroSubtitle: {
    fontSize: 13,
  },
  counterBadge: {
    alignSelf: 'flex-start',
    marginTop: 8,
    backgroundColor: '#1E88E522',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  counterBadgeText: {
    color: '#64B5F6',
    fontSize: 12,
    fontWeight: '700',
  },
  row: {
    flexDirection: 'row',
    gap: 10,
  },
  toggleBtn: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: '#334155',
    alignItems: 'center',
  },
  toggleBtnText: {
    color: '#F8FAFC',
    fontSize: 12,
    fontWeight: '600',
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    marginTop: 4,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  actionBtn: {
    width: '48%',
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: 12,
    alignItems: 'center',
  },
  actionBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  crashFallback: {
    padding: 14,
    borderRadius: 12,
    backgroundColor: '#E5393522',
    borderWidth: 1,
    borderColor: '#E53935',
    gap: 10,
  },
  crashFallbackText: {
    color: '#EF5350',
    fontSize: 13,
    fontWeight: '600',
  },
  resetBtn: {
    alignSelf: 'flex-start',
    backgroundColor: '#E53935',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  resetBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  primaryButton: {
    backgroundColor: '#1E88E5',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  versionFooter: {
    paddingVertical: 16,
    alignItems: 'center',
  },
  versionText: {
    fontSize: 12,
    textAlign: 'center',
  },
});
