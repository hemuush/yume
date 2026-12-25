import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { AppState, Linking, Text, type AppStateStatus } from 'react-native';
import type { ReactNode } from 'react';
import RootLayout from '../../app/_layout';
import { getAppearance, getHideSensitiveAmounts } from '@/db/settings';
import { preventScreenCaptureAsync } from 'expo-screen-capture';
import { router } from 'expo-router';
import type { NotificationRoute } from '@/lib/notifications';
import { runAppMaintenance } from '@/lib/runAppMaintenance';

let mockLockEnabled = false;
let mockNotificationListener: ((route: NotificationRoute) => void) | null = null;

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-router', () => ({
  Stack: Object.assign(
    () => {
      const React = require('react');
      const { HomeStartupContext } = require('@/lib/HomeStartupContext');
      const { markHomeReady } = React.useContext(HomeStartupContext);
      return React.createElement(
        require('react-native').Text,
        { onPress: markHomeReady },
        'Financial screens'
      );
    },
    { Screen: () => null }
  ),
  useRootNavigationState: () => ({ key: 'ready' }),
  usePathname: () => '/',
  router: { navigate: jest.fn() },
}));
jest.mock('expo-screen-capture', () => ({
  preventScreenCaptureAsync: jest.fn(async () => {}),
  allowScreenCaptureAsync: async () => {},
}));
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaProvider: ({ children }: { children: ReactNode }) => children,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('react-native-keyboard-controller', () => ({ KeyboardProvider: ({ children }: any) => children }));
jest.mock('@/db/client', () => ({ getDb: async () => ({}) }));
jest.mock('@/db/settings', () => ({
  getHasOnboarded: async () => true,
  setHasOnboarded: jest.fn(),
  getAppLockEnabled: async () => false,
  getHideSensitiveAmounts: jest.fn(),
  getAppearance: jest.fn(async () => 'system'),
  getCachedAppearance: () => 'system',
  setAppearance: jest.fn(async () => {}),
}));
jest.mock('@/db/ledger', () => ({ listAccounts: jest.fn(), listTransactions: jest.fn() }));
jest.mock('@/lib/runAppMaintenance', () => ({ runAppMaintenance: jest.fn(async () => {}) }));
jest.mock('@/lib/runWhenIdle', () => ({ runWhenIdle: (task: () => void) => setTimeout(task, 0) }));
jest.mock('@/lib/notifications', () => ({
  askNotificationPermissionOnce: async () => false,
  ensureAndroidChannel: async () => {},
  rebuildNotifications: async () => {},
  cancelLegacyScheduledNotifications: async () => {},
  subscribeToNotificationTaps: (listener: (route: NotificationRoute) => void) => {
    mockNotificationListener = listener;
    return () => {
      mockNotificationListener = null;
    };
  },
}));
jest.mock('@/widgets/notifyWidgets', () => ({ refreshAllWidgets: jest.fn() }));
jest.mock('@/lib/appIcon', () => ({ restoreDefaultAppIcon: async () => {} }));
jest.mock('@/components/ErrorBoundary', () => ({ ErrorBoundary: ({ children }: any) => children }));
jest.mock('@/theme/AccentContext', () => ({
  AccentProvider: ({ children }: { children: ReactNode }) => children,
  useAccent: () => ({ themeSaveError: null, waitForThemePersistence: async () => undefined }),
}));
jest.mock('@/theme/PrivacyContext', () => ({ PrivacyProvider: ({ children }: any) => children }));
jest.mock('@/lib/AppLockContext', () => ({
  AppLockProvider: ({ children }: any) => children,
  useAppLock: () => ({ lockEnabled: mockLockEnabled }),
}));
jest.mock('@/components/UndoToast', () => ({ UndoToastProvider: ({ children }: any) => children }));
jest.mock('@/components/MilestoneNote', () => ({
  MilestoneNoteProvider: ({ children }: any) => children,
  BudgetMonthWatcher: () => null,
}));
jest.mock('@/components/AppDialog', () => ({ AppDialogHost: () => null }));
jest.mock('@/components/LockScreen', () => {
  const LockScreen = () => null;
  return { LockScreen };
});
jest.mock('@/features/onboarding/Onboarding', () => ({ Onboarding: () => null }));
jest.mock('@/components/PrimaryButton', () => ({ PrimaryButton: () => null }));

let tree: ReactTestRenderer;
const shown = () => tree.root.findAllByType(Text).map((n) => n.props.children);
beforeEach(() => {
  mockLockEnabled = false;
  mockNotificationListener = null;
  jest.mocked(preventScreenCaptureAsync).mockResolvedValue(undefined);
});
afterEach(() => {
  act(() => tree?.unmount());
  jest.clearAllMocks();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

function mockAppState() {
  const listeners = new Set<(next: AppStateStatus) => void>();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, listener) => {
    const callback = listener as (next: AppStateStatus) => void;
    listeners.add(callback);
    return { remove: () => void listeners.delete(callback) };
  });
  return (next: AppStateStatus) => listeners.forEach((listener) => listener(next));
}

it('does not mount financial screens until the saved privacy preference is loaded', async () => {
  let finish!: (hidden: boolean) => void;
  jest.mocked(getHideSensitiveAmounts).mockReturnValue(
    new Promise((resolve) => {
      finish = resolve;
    })
  );
  await act(async () => {
    tree = create(<RootLayout />);
  });
  expect(shown()).not.toContain('Financial screens');
  await act(async () => {
    finish(true);
  });
  expect(shown()).toContain('Financial screens');
});

it('starts maintenance once Home is ready without waiting for the fallback timer', async () => {
  jest.useFakeTimers();
  const emit = mockAppState();
  jest.mocked(getHideSensitiveAmounts).mockResolvedValue(false);
  await act(async () => {
    tree = create(<RootLayout />);
  });
  act(() => {
    emit('active');
    jest.advanceTimersByTime(1000);
  });
  expect(runAppMaintenance).not.toHaveBeenCalled();
  act(() => tree.root.findByType(Text).props.onPress());
  act(() => jest.advanceTimersByTime(1));
  expect(runAppMaintenance).toHaveBeenCalledTimes(1);
  act(() => jest.advanceTimersByTime(6000));
  expect(runAppMaintenance).toHaveBeenCalledTimes(1);
  act(() => {
    emit('background');
    emit('active');
    jest.advanceTimersByTime(1);
  });
  expect(runAppMaintenance).toHaveBeenCalledTimes(2);
});

it('relocks after a long absence even if startup maintenance is still pending', async () => {
  jest.useFakeTimers();
  const emit = mockAppState();
  mockLockEnabled = true;
  jest.mocked(getHideSensitiveAmounts).mockResolvedValue(false);
  await act(async () => {
    tree = create(<RootLayout />);
  });
  expect(shown()).toContain('Financial screens');
  act(() => {
    emit('background');
    jest.setSystemTime(Date.now() + 61_000);
    emit('active');
  });
  expect(shown()).not.toContain('Financial screens');
  expect(runAppMaintenance).not.toHaveBeenCalled();
});

it('opens the widget’s screen after unlocking when its link arrived just before the relock', async () => {
  jest.useFakeTimers();
  const emit = mockAppState();
  let link: (event: { url: string }) => void = () => {};
  jest.spyOn(Linking, 'addEventListener').mockImplementation((_event, listener) => {
    link = listener;
    return { remove: () => {} } as ReturnType<typeof Linking.addEventListener>;
  });
  mockLockEnabled = true;
  jest.mocked(getHideSensitiveAmounts).mockResolvedValue(false);
  await act(async () => {
    tree = create(<RootLayout />);
  });
  act(() => {
    emit('background');
    jest.setSystemTime(Date.now() + 61_000);
    link({ url: 'yume://add-transaction?type=expense' });
    emit('active');
  });
  act(() => jest.advanceTimersByTime(1));
  expect(router.navigate).not.toHaveBeenCalled();
  act(() => tree.root.findByType(require('@/components/LockScreen').LockScreen).props.onUnlocked());
  act(() => jest.advanceTimersByTime(1));
  expect(router.navigate).toHaveBeenCalledWith('/add-transaction?type=expense');
});

it('still opens when the saved colour mode cannot be read (it only changes how the app looks)', async () => {
  jest.mocked(getHideSensitiveAmounts).mockResolvedValue(false);
  jest.mocked(getAppearance).mockRejectedValueOnce(new Error('Appearance read failed'));
  jest.mocked(getAppearance).mockRejectedValueOnce(new Error('Appearance read failed'));
  await act(async () => {
    tree = create(<RootLayout />);
  });
  expect(shown()).toContain('Financial screens');
  expect(shown()).not.toContain('Database failed to start');
});

it('keeps financial screens unmounted when the privacy preference cannot be read', async () => {
  jest.mocked(getHideSensitiveAmounts).mockRejectedValue(new Error('Preference read failed'));
  await act(async () => {
    tree = create(<RootLayout />);
  });
  expect(shown()).not.toContain('Financial screens');
  expect(shown()).toContain('Preference read failed');
});

it('keeps unlocked financial screens unmounted until required capture protection succeeds', async () => {
  // The shared preference represents an enabled lock after authentication/toggling in Settings.
  mockLockEnabled = true;
  jest.mocked(getHideSensitiveAmounts).mockResolvedValue(false);
  let finish: (() => void) | undefined;
  jest.mocked(preventScreenCaptureAsync).mockReturnValue(
    new Promise((resolve) => {
      finish = resolve;
    })
  );
  await act(async () => {
    tree = create(<RootLayout />);
  });
  expect(shown()).not.toContain('Financial screens');
  if (!finish) throw new Error('Protection was not requested');
  await act(async () => {
    finish?.();
  });
  expect(shown()).toContain('Financial screens');
});

it('keeps unlocked financial screens unmounted when required capture protection fails', async () => {
  mockLockEnabled = true;
  jest.mocked(getHideSensitiveAmounts).mockResolvedValue(false);
  jest.mocked(preventScreenCaptureAsync).mockRejectedValue(new Error('Native capture failure'));
  await act(async () => {
    tree = create(<RootLayout />);
  });
  expect(shown()).not.toContain('Financial screens');
  expect(shown()).toContain('Screen protection unavailable');
  expect(shown()).not.toContain('Native capture failure');
});

it('retains a notification route until required screen protection succeeds', async () => {
  jest.useFakeTimers();
  mockLockEnabled = true;
  jest.mocked(getHideSensitiveAmounts).mockResolvedValue(false);
  let finish: (() => void) | undefined;
  jest.mocked(preventScreenCaptureAsync).mockReturnValue(
    new Promise((resolve) => {
      finish = resolve;
    })
  );
  await act(async () => {
    tree = create(<RootLayout />);
  });
  const notify = mockNotificationListener;
  if (!notify) throw new Error('Notification subscription missing');
  await act(async () => {
    notify('/loans');
  });
  act(() => jest.runOnlyPendingTimers());
  expect(router.navigate).not.toHaveBeenCalled();
  if (!finish) throw new Error('Protection was not requested');
  await act(async () => {
    finish?.();
  });
  act(() => jest.runOnlyPendingTimers());
  expect(router.navigate).toHaveBeenCalledWith('/loans');
});
