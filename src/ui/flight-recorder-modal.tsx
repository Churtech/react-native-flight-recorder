import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Dimensions,
  FlatList,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { resolvePlatformAdapters } from '../adapters/platform-adapters';
import type { FlightRecorderPlatformAdapters } from '../adapters/types';
import { FlightRecorder } from '../core/flight-recorder';
import {
  FlightLogEntry,
  formatErrorValue,
  formatFlightLogTimestamp,
} from '../models/flight-log-entry';
import {
  FlightLogLevel,
  getFlightLogLevelTag,
} from '../models/flight-log-level';
import type { FlightRecorderIcons } from '../models/flight-recorder-icons';
import {
  FlightRecorderStrings,
  resolveFlightRecorderStrings,
} from '../models/flight-recorder-strings';
import {
  colorForLogLevel,
  FlightRecorderTheme,
  resolveFlightRecorderTheme,
} from '../models/flight-recorder-theme';
import type { FlightLogStorage } from '../storage/flight-log-storage';

export interface FlightRecorderModalProps {
  visible: boolean;
  onClose: () => void;
  storage?: FlightLogStorage;
  theme?: Partial<FlightRecorderTheme>;
  strings?: Partial<FlightRecorderStrings>;
  icons?: FlightRecorderIcons;
  platformAdapters?: FlightRecorderPlatformAdapters;
}

const DEFAULT_MONO_FONT = Platform.select({
  ios: 'Menlo',
  android: 'monospace',
  default: 'monospace',
});

export function FlightRecorderModal({
  visible,
  onClose,
  storage = FlightRecorder.instance.storage,
  theme: themeProp,
  strings: stringsProp,
  icons = {},
  platformAdapters,
}: FlightRecorderModalProps): React.JSX.Element {
  const theme = useMemo(
    () => resolveFlightRecorderTheme(themeProp),
    [themeProp],
  );
  const strings = useMemo(
    () => resolveFlightRecorderStrings(stringsProp),
    [stringsProp],
  );
  const adapters = useMemo(
    () =>
      resolvePlatformAdapters(
        platformAdapters ?? storage.options.platformAdapters,
      ),
    [platformAdapters, storage.options.platformAdapters],
  );

  const [selectedLevel, setSelectedLevel] = useState<FlightLogLevel | null>(
    null,
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [revision, setRevision] = useState(storage.count);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  const toastOpacity = useRef(new Animated.Value(0)).current;
  const toastTranslateY = useRef(new Animated.Value(8)).current;
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setRevision(storage.count);
    const unsubscribe = storage.subscribe((nextCount) => {
      setRevision(nextCount);
    });
    return unsubscribe;
  }, [storage]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showFeedback = useCallback(
    (message: string) => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
      setFeedbackMessage(message);
      Animated.parallel([
        Animated.timing(toastOpacity, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.timing(toastTranslateY, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();

      toastTimerRef.current = setTimeout(() => {
        Animated.parallel([
          Animated.timing(toastOpacity, {
            toValue: 0,
            duration: 200,
            useNativeDriver: true,
          }),
          Animated.timing(toastTranslateY, {
            toValue: 8,
            duration: 200,
            useNativeDriver: true,
          }),
        ]).start(() => {
          setFeedbackMessage(null);
        });
      }, 2000);
    },
    [toastOpacity, toastTranslateY],
  );

  const logs = useMemo(() => {
    void revision;
    const filtered = storage.getLogs({
      filterLevel: selectedLevel,
      searchQuery,
    });
    // Render newest entries at the top (matching Flutter viewer)
    return [...filtered].reverse();
  }, [storage, selectedLevel, searchQuery, revision]);

  const handleCopyLogs = useCallback(async () => {
    const content = storage.getLogsAsString({
      filterLevel: selectedLevel,
      searchQuery,
    });
    try {
      await adapters.clipboard.copy(content);
      await adapters.haptics.impact('light');
      showFeedback(strings.logsCopied);
    } catch {
      // Swallow clipboard errors just like the Flutter reference
    }
  }, [
    storage,
    selectedLevel,
    searchQuery,
    adapters,
    showFeedback,
    strings.logsCopied,
  ]);

  const handleExportLogs = useCallback(async () => {
    try {
      const fileUri = await storage.getLogFileUri();
      const message = storage.getLogsAsString();
      await adapters.share.share({
        title: strings.shareSubject,
        message,
        fileUri,
      });
    } catch {
      // Swallow share cancellation / errors
    }
  }, [storage, adapters, strings.shareSubject]);

  const handleClearLogs = useCallback(() => {
    Alert.alert(strings.confirmClearTitle, strings.confirmClearMessage, [
      { text: strings.cancel, style: 'cancel' },
      {
        text: strings.confirm,
        style: 'destructive',
        onPress: () => {
          void storage.clearLogs().then(() => {
            showFeedback(strings.logsCleared);
          });
        },
      },
    ]);
  }, [strings, storage, showFeedback]);

  const toggleLevel = useCallback((level: FlightLogLevel | null) => {
    setSelectedLevel((current) => (current === level ? null : level));
  }, []);

  const monoFont = theme.monospaceFontFamily ?? DEFAULT_MONO_FONT;
  const dialogHeight = Math.round(Dimensions.get('window').height * 0.85);

  const renderLogItem = useCallback(
    ({ item }: { item: FlightLogEntry }) => {
      const levelColor = colorForLogLevel(theme, item.level);
      const time = formatFlightLogTimestamp(item.timestamp);
      const hasMeta =
        item.metadata !== undefined && Object.keys(item.metadata).length > 0;

      return (
        <View
          style={[
            styles.logRow,
            { borderBottomColor: theme.borderColor },
          ]}
        >
          <Text
            selectable
            style={[
              styles.logText,
              { color: theme.textColor, fontFamily: monoFont },
            ]}
          >
            <Text style={[styles.logMetaText, { color: theme.mutedTextColor }]}>
              [{time}]{' '}
            </Text>
            <Text style={[styles.logLevelText, { color: levelColor }]}>
              [{getFlightLogLevelTag(item.level)}]{' '}
            </Text>
            {item.tag ? (
              <Text
                style={[styles.logTagText, { color: theme.secondaryColor }]}
              >
                [{item.tag}]{' '}
              </Text>
            ) : null}
            <Text>{item.message}</Text>
            {hasMeta ? (
              <Text
                style={[styles.logMetaText, { color: theme.mutedTextColor }]}
              >
                {'\n  Meta: '}
                {JSON.stringify(item.metadata)}
              </Text>
            ) : null}
            {item.error !== undefined && item.error !== null ? (
              <Text style={[styles.logErrorText, { color: theme.errorColor }]}>
                {'\n  Error: '}
                {formatErrorValue(item.error)}
              </Text>
            ) : null}
            {item.stackTrace ? (
              <Text
                style={[
                  styles.logStackText,
                  { color: theme.errorColor, opacity: 0.75 },
                ]}
              >
                {'\n  '}
                {item.stackTrace}
              </Text>
            ) : null}
          </Text>
        </View>
      );
    },
    [theme, monoFont],
  );

  const filterChips: Array<{
    level: FlightLogLevel | null;
    label: string;
    activeColor: string;
  }> = [
    { level: null, label: strings.filterAll, activeColor: theme.primaryColor },
    {
      level: 'debug',
      label: strings.filterDebug,
      activeColor: theme.debugColor,
    },
    { level: 'info', label: strings.filterInfo, activeColor: theme.infoColor },
    {
      level: 'warning',
      label: strings.filterWarning,
      activeColor: theme.warningColor,
    },
    {
      level: 'error',
      label: strings.filterError,
      activeColor: theme.errorColor,
    },
  ];

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View
          style={[
            styles.dialog,
            {
              height: dialogHeight,
              borderRadius: theme.borderRadius,
              backgroundColor: theme.backgroundColor,
              borderColor: theme.borderColor,
            },
          ]}
        >
          {/* Header */}
          <View
            style={[
              styles.header,
              { borderBottomColor: theme.borderColor },
            ]}
          >
            <View style={styles.headerTitleGroup}>
              <View style={styles.iconSlot}>
                {icons.terminal ?? (
                  <Text
                    style={[
                      styles.defaultHeaderIcon,
                      { color: theme.primaryColor },
                    ]}
                  >
                    {'>_'}
                  </Text>
                )}
              </View>
              <Text
                numberOfLines={1}
                style={[styles.title, { color: theme.textColor }]}
              >
                {strings.title}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={strings.close}
              testID="flight-recorder-close-btn"
              onPress={onClose}
              style={styles.iconButton}
            >
              {icons.close ?? (
                <Text
                  style={[styles.defaultIconText, { color: theme.textColor }]}
                >
                  ✕
                </Text>
              )}
            </Pressable>
          </View>

          {/* Search Bar */}
          <View style={styles.searchContainer}>
            <View
              style={[
                styles.searchInputWrapper,
                {
                  backgroundColor: theme.cardColor,
                  borderColor: theme.borderColor,
                },
              ]}
            >
              <View style={styles.searchPrefixIcon}>
                {icons.search ?? (
                  <Text
                    style={[
                      styles.defaultSmallIcon,
                      { color: theme.mutedTextColor },
                    ]}
                  >
                    ⌕
                  </Text>
                )}
              </View>
              <TextInput
                testID="flight-recorder-search-input"
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder={strings.searchHint}
                placeholderTextColor={theme.mutedTextColor}
                style={[styles.searchInput, { color: theme.textColor }]}
                autoCapitalize="none"
                autoCorrect={false}
              />
              {searchQuery.length > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  testID="flight-recorder-clear-search-btn"
                  onPress={() => setSearchQuery('')}
                  style={styles.clearSearchButton}
                >
                  {icons.clearSearch ?? (
                    <Text
                      style={[
                        styles.defaultSmallIcon,
                        { color: theme.mutedTextColor },
                      ]}
                    >
                      ✕
                    </Text>
                  )}
                </Pressable>
              ) : null}
            </View>
          </View>

          {/* Level Filter Chips */}
          <View style={styles.chipsWrapper}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipsContent}
            >
              {filterChips.map((chip) => {
                const isSelected = selectedLevel === chip.level;
                return (
                  <Pressable
                    key={chip.level ?? 'all'}
                    accessibilityRole="button"
                    testID={`flight-recorder-chip-${chip.level ?? 'all'}`}
                    onPress={() => toggleLevel(chip.level)}
                    style={[
                      styles.chip,
                      {
                        borderColor: isSelected
                          ? chip.activeColor
                          : theme.borderColor,
                        backgroundColor: isSelected
                          ? `${chip.activeColor}1A`
                          : theme.cardColor,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipLabel,
                        {
                          color: isSelected
                            ? chip.activeColor
                            : theme.mutedTextColor,
                          fontWeight: isSelected ? '700' : '500',
                        },
                      ]}
                    >
                      {chip.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          {/* Log List */}
          <View style={styles.listContainer}>
            {logs.length === 0 ? (
              <View style={styles.emptyState}>
                <Text
                  style={[
                    styles.emptyText,
                    { color: theme.mutedTextColor },
                  ]}
                >
                  {strings.noLogsFound}
                </Text>
              </View>
            ) : (
              <View
                style={[
                  styles.listCard,
                  {
                    backgroundColor: theme.cardColor,
                    borderColor: theme.borderColor,
                  },
                ]}
              >
                <FlatList
                  data={logs}
                  keyExtractor={(item) => item.id}
                  renderItem={renderLogItem}
                  keyboardShouldPersistTaps="handled"
                />
              </View>
            )}
          </View>

          {/* Bottom Action Toolbar */}
          <View
            style={[
              styles.toolbar,
              { borderTopColor: theme.borderColor },
            ]}
          >
            <View style={styles.toolbarLeft}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={strings.clearLogs}
                testID="flight-recorder-clear-btn"
                onPress={handleClearLogs}
                style={[
                  styles.outlinedButton,
                  { borderColor: theme.borderColor },
                ]}
              >
                {icons.delete ?? (
                  <Text
                    style={[styles.defaultIconText, { color: theme.errorColor }]}
                  >
                    ⌫
                  </Text>
                )}
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={strings.copyLogs}
                testID="flight-recorder-copy-btn"
                onPress={handleCopyLogs}
                style={[
                  styles.outlinedButton,
                  { borderColor: theme.borderColor },
                ]}
              >
                {icons.copy ?? (
                  <Text
                    style={[styles.defaultIconText, { color: theme.textColor }]}
                  >
                    ⧉
                  </Text>
                )}
              </Pressable>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={strings.exportLogs}
              testID="flight-recorder-export-btn"
              onPress={handleExportLogs}
              style={[
                styles.exportButton,
                { backgroundColor: theme.primaryColor },
              ]}
            >
              <View style={styles.exportIconSlot}>
                {icons.export ?? (
                  <Text style={styles.exportButtonText}>↗</Text>
                )}
              </View>
              <Text style={styles.exportButtonText}>{strings.exportLogs}</Text>
            </Pressable>
          </View>

          {/* Floating Feedback Toast */}
          {feedbackMessage ? (
            <Animated.View
              pointerEvents="none"
              testID="flight-recorder-toast"
              style={[
                styles.toast,
                {
                  backgroundColor: theme.toastBackgroundColor,
                  opacity: toastOpacity,
                  transform: [{ translateY: toastTranslateY }],
                },
              ]}
            >
              <View style={styles.toastIconSlot}>
                {icons.feedbackSuccess ?? (
                  <Text style={{ color: theme.toastTextColor, fontSize: 14 }}>
                    ✓
                  </Text>
                )}
              </View>
              <Text
                style={[styles.toastText, { color: theme.toastTextColor }]}
              >
                {feedbackMessage}
              </Text>
            </Animated.View>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingVertical: 24,
  },
  dialog: {
    width: '100%',
    borderWidth: 1,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  headerTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 8,
  },
  iconSlot: {
    marginRight: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  defaultHeaderIcon: {
    fontSize: 16,
    fontWeight: '700',
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    flexShrink: 1,
  },
  iconButton: {
    padding: 6,
    borderRadius: 8,
  },
  defaultIconText: {
    fontSize: 16,
    fontWeight: '600',
  },
  defaultSmallIcon: {
    fontSize: 14,
  },
  searchContainer: {
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 6,
  },
  searchInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    height: 40,
  },
  searchPrefixIcon: {
    marginRight: 6,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    paddingVertical: 0,
  },
  clearSearchButton: {
    padding: 4,
  },
  chipsWrapper: {
    paddingVertical: 4,
  },
  chipsContent: {
    paddingHorizontal: 12,
    gap: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
  },
  chipLabel: {
    fontSize: 12,
  },
  listContainer: {
    flex: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  listCard: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    padding: 8,
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  emptyText: {
    fontSize: 13,
    textAlign: 'center',
  },
  logRow: {
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  logText: {
    fontSize: 12,
    lineHeight: 17,
  },
  logMetaText: {
    fontSize: 11,
  },
  logLevelText: {
    fontSize: 11,
    fontWeight: '700',
  },
  logTagText: {
    fontSize: 11,
    fontWeight: '600',
  },
  logErrorText: {
    fontSize: 11,
    fontWeight: '700',
  },
  logStackText: {
    fontSize: 10,
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderTopWidth: 1,
  },
  toolbarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  outlinedButton: {
    width: 40,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exportButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    height: 38,
    borderRadius: 10,
  },
  exportIconSlot: {
    marginRight: 6,
  },
  exportButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  toast: {
    position: 'absolute',
    bottom: 68,
    left: 24,
    right: 24,
    borderRadius: 24,
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
  },
  toastIconSlot: {
    marginRight: 8,
  },
  toastText: {
    fontSize: 13,
    fontWeight: '600',
  },
});
