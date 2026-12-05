# react-native-flight-recorder

An in-app diagnostic blackbox and flight recorder for **React Native (Expo & Bare)** and **Web** applications.

Captures unhandled JS/async errors, React render crashes, user breadcrumbs, and HTTP network requests (`axios` and `fetch`) in an in-memory circular ring buffer with optional rotating disk persistence. Includes an interactive developer modal viewer triggered via secret gestures (long-press, double-tap, or N consecutive taps).

Zero mandatory native dependencies — plug in Expo or Bare React Native adapters whenever you need file persistence, native clipboard, or haptics.

---

## Features

- **Circular Ring Buffer**: Keeps the latest *N* logs in memory with FIFO eviction and zero memory leaks.
- **Pluggable Rotating Persistence**:
  - **Expo**: `createExpoFileSystemAdapter(FileSystem)` with automatic rotation (`flight_recorder.log` -> `flight_recorder.log.old.log`).
  - **Bare React Native**: `createRnfsStorageAdapter(RNFS)` with automatic rotation.
  - **Cross-platform KV**: `createAsyncStorageAdapter(AsyncStorage)`.
  - **Web**: Automatically persists to `window.localStorage` out of the box.
- **Secret Gesture Trigger (`FlightRecorderTrigger`)**: Wrap any component (version label, logo, header) to open the modal on `longPress`, `doubleTap`, or `multiTap` with haptic feedback.
- **Diagnostic Viewer Modal (`FlightRecorderModal`)**:
  - Real-time search across messages, tags, and errors.
  - Severity filter chips (`All`, `Debug`, `Info`, `Warn`, `Error`).
  - Copy filtered logs to clipboard with animated feedback toast.
  - Share/export logs via native Share Sheet (or `expo-sharing`).
  - Wipe logs with confirmation dialog.
- **Sensitive Data Redaction**: Recursively masks passwords, bearer tokens, secrets, PINs, CVVs, and credit card numbers with circular reference protection.
- **HTTP Interceptors**:
  - Zero-boilerplate Axios interceptor (`attachAxiosFlightRecorder`).
  - Zero-dependency `fetch` wrapper (`createFlightRecorderFetch`).
- **Automatic Crash & Error Hooks**:
  - `FlightRecorder.instance.installErrorHooks()` for `ErrorUtils` global crashes and `unhandledrejection`.
  - `<FlightRecorderErrorBoundary>` for React render errors + component stacks.
- **Multi-language & Theming**: English default, Spanish preset (`createSpanishFlightRecorderStrings()`), default + dark console theme (`createDarkConsoleFlightRecorderTheme()`), and customizable icon slots (`FlightRecorderIcons`).

---

## Installation

```bash
npm install react-native-flight-recorder
```

Or install directly from GitHub:

```bash
npm install github:Churtech/react-native-flight-recorder
```

No native linking is required for core functionality. To enable rotating file storage or native clipboard/haptics, pass your existing Expo or Bare RN modules to the provided adapter factories.

---

## Quickstart

### 1. Initialize at app startup

#### Expo (Managed / Prebuild)

```ts
import * as FileSystem from 'expo-file-system';
import * as Clipboard from 'expo-clipboard';
import * as Sharing from 'expo-sharing';
import * as Haptics from 'expo-haptics';
import {
  FlightRecorder,
  createExpoFileSystemAdapter,
  createExpoClipboardAdapter,
  createExpoSharingAdapter,
  createExpoHapticsAdapter,
} from 'react-native-flight-recorder';

await FlightRecorder.instance.init({
  maxInMemoryLogs: 500,
  enableFilePersistence: true,
  maxFileSizeBytes: 2 * 1024 * 1024, // 2 MB
  sanitizeSecrets: true,
  attachErrorHooks: true,
  storageAdapter: createExpoFileSystemAdapter(FileSystem),
  platformAdapters: {
    clipboard: createExpoClipboardAdapter(Clipboard),
    share: createExpoSharingAdapter(Sharing),
    haptics: createExpoHapticsAdapter(Haptics),
  },
});

FlightRecorder.instance.setDiagnosticHeader({
  appName: 'MyAwesomeApp',
  appVersion: '1.2.0',
  buildNumber: '45',
  deviceModel: 'iPhone 15 / Pixel 8',
  osVersion: 'iOS 17 / Android 14',
  userId: 'user_12345',
});
```

#### Bare React Native

```ts
import RNFS from 'react-native-fs';
import Clipboard from '@react-native-clipboard/clipboard';
import {
  FlightRecorder,
  createRnfsStorageAdapter,
  createRnClipboardAdapter,
} from 'react-native-flight-recorder';

await FlightRecorder.instance.init({
  attachErrorHooks: true,
  storageAdapter: createRnfsStorageAdapter(RNFS),
  platformAdapters: {
    clipboard: createRnClipboardAdapter(Clipboard),
  },
});
```

---

### 2. Add secret gesture trigger in your UI

```tsx
import { Text } from 'react-native';
import {
  FlightRecorderTrigger,
  createSpanishFlightRecorderStrings,
  createDarkConsoleFlightRecorderTheme,
} from 'react-native-flight-recorder';

<FlightRecorderTrigger
  mode="longPress" // or "doubleTap" | "multiTap"
  strings={createSpanishFlightRecorderStrings()}
  theme={createDarkConsoleFlightRecorderTheme()}
>
  <Text>Version 1.2.0 (Hold to open blackbox)</Text>
</FlightRecorderTrigger>;
```

Or open the viewer imperatively from anywhere using `FlightRecorderProvider` and `useFlightRecorderViewer()`:

```tsx
import {
  FlightRecorderProvider,
  FlightRecorderErrorBoundary,
  useFlightRecorderViewer,
} from 'react-native-flight-recorder';

export function App() {
  return (
    <FlightRecorderErrorBoundary>
      <FlightRecorderProvider>
        <RootNavigator />
      </FlightRecorderProvider>
    </FlightRecorderErrorBoundary>
  );
}

function DebugButton() {
  const { openViewer } = useFlightRecorderViewer();
  return <Button title="Open Logs" onPress={() => openViewer()} />;
}
```

---

### 3. Record logs & HTTP traffic

```ts
import axios from 'axios';
import {
  FlightRecorder,
  attachAxiosFlightRecorder,
  createFlightRecorderFetch,
} from 'react-native-flight-recorder';

FlightRecorder.instance.info('User completed KYC step 1', { tag: 'ONBOARDING' });
FlightRecorder.instance.debug('Rendering 12 items', { tag: 'UI' });
FlightRecorder.instance.warn('Slow payment response', {
  tag: 'PAYMENTS',
  metadata: { latencyMs: 1250 },
});
FlightRecorder.instance.error('Charge failed', {
  tag: 'PAYMENTS',
  error: new Error('Gateway timeout'),
});

// Axios interceptor
const api = axios.create({ baseURL: 'https://api.example.com' });
const detach = attachAxiosFlightRecorder(api);

// Or wrapped fetch
const recordedFetch = createFlightRecorderFetch();
await recordedFetch('https://api.example.com/v1/profile');
```

---

## Architecture Overview

```
                   +--------------------------------+
                   |         FlightRecorder         |  <-- Facade
                   +---------------+----------------+
                                   |
             +---------------------+---------------------+
             |                                           |
             v                                           v
   +--------------------+                      +--------------------+
   |  FlightLogStorage  |                      |   FlightRecorderUI |
   +---------+----------+                      +---------+----------+
             |                                           |
    +--------+--------+                         +--------+--------+
    |                 |                         |                 |
    v                 v                         v                 v
In-Memory      Storage Adapters           Modal Viewer      Gesture Trigger
Ring Buffer   (Expo FS / RNFS /          (Search, Filter,   (Long-press /
               AsyncStorage / Web)        Copy & Export)     Multi-tap)
```

---

## Example App

A ready-to-run Expo sample app demonstrating log simulation, secret redaction, live `fetch()` interception, `FlightRecorderErrorBoundary`, theme/language switching, and both `longPress` and 5-tap `multiTap` triggers is included in [`example/`](example).

To run it:

```bash
cd example
npm install
npm start
```

---

## Development

```bash
npm run typecheck
npm test
npm run build
```

---

## License

MIT
