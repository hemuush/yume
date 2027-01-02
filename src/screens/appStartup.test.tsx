/**
 * The real root layout, tab layout and Home screen started under the real Expo Router (every other screen test
 * replaces the router), the way the app opens on a fresh install and on a phone that has been set up. A crash while
 * starting, the error screen, or any console error fails it. The database is a real SQLite engine; the native
 * pieces (notifications, keyboard, haptics) are stand-ins.
 */
import { Text } from 'react-native';
import { toLocalIsoDate } from '@/lib/date';
import { createRealDataTestDb, AsyncDb } from '@/test-support/realDataTestDb';

jest.setTimeout(60000);
let mockDb: AsyncDb;
jest.mock('@/db/client', () => ({ ...jest.requireActual('@/db/client'), getDb: async () => mockDb }));
jest.mock('@/lib/haptics', () => ({
  haptics: { tap: jest.fn(), confirm: jest.fn(), warn: jest.fn(), select: jest.fn() },
}));
const mockAskPermission = jest.fn(async () => false);
jest.mock('@/lib/notifications', () => ({
  ...jest.requireActual('@/lib/notificationPlan'),
  askNotificationPermissionOnce: () => mockAskPermission(),
  rebuildNotifications: async () => true,
  ensureAndroidChannel: async () => {},
  cancelLegacyScheduledNotifications: async () => {},
  subscribeToNotificationTaps: () => () => {},
}));
jest.mock('react-native-keyboard-controller', () => ({
  useReanimatedKeyboardAnimation: () => ({ height: { get: () => 0 } }),
  useKeyboardState: () => false,
  KeyboardAwareScrollView: require('react-native').ScrollView,
  KeyboardStickyView: require('react-native').View,
  KeyboardAvoidingView: require('react-native').View,
  KeyboardProvider: ({ children }: { children: unknown }) => children,
}));
import { router } from 'expo-router';
import { renderRouter, screen, act, fireEvent } from 'expo-router/testing-library';

// expo-router/testing-library installs an empty Reanimated module when Reanimated's own mock cannot load; fill it
// with the repo's stand-in plus the few helpers the Home screen calls.
Object.assign(
  jest.requireMock('react-native-reanimated'),
  require('@/test-support/reanimatedMock').createReanimatedMock(),
  {
    interpolateColor: (_value: number, _input: number[], output: string[]) => output[0],
    interpolate: (_value: number, _input: number[], output: number[]) => output[0],
    runOnJS: (fn: unknown) => fn,
    runOnUI: (fn: unknown) => fn,
    useAnimatedReaction: () => {},
    useDerivedValue: (fn: () => unknown) => ({ value: fn(), get: fn, set: () => {} }),
  }
);

const stub = (name: string) =>
  function Stub() {
    return <Text>{name}</Text>;
  };

function visibleText(node: unknown, out: string[] = []): string[] {
  if (node == null) return out;
  if (typeof node === 'string') out.push(node);
  else if (Array.isArray(node)) node.forEach((n) => visibleText(n, out));
  else (node as { children?: unknown[] }).children?.forEach((c) => visibleText(c, out));
  return out;
}

async function start(seed: (db: AsyncDb) => Promise<void> = async () => {}) {
  mockDb = createRealDataTestDb();
  await mockDb.execAsync(require('@/db/schema').CREATE_TABLES_SQL);
  await seed(mockDb);
  const errors: string[] = [];
  const spy = jest.spyOn(console, 'error').mockImplementation((...args) => {
    const message = String(args[0]).slice(0, 300);
    // React objects to stepping fake timers inside an async act, which is how this harness has to start the app.
    if (!message.startsWith('You called act(async')) errors.push(message);
  });
  const root = require('../../app/_layout');
  const view = await renderRouter(
    {
      _layout: { default: root.default, unstable_settings: root.unstable_settings },
      '(tabs)/_layout': require('../../app/(tabs)/_layout').default,
      '(tabs)/index': require('../../app/(tabs)/index').default,
      '(tabs)/transactions': require('../../app/(tabs)/transactions').default,
      '(tabs)/add': stub('add'),
      '(tabs)/plan': stub('plan'),
      '(tabs)/reports': stub('reports'),
      'add-transaction': require('../../app/add-transaction').default,
    },
    { initialUrl: '/' }
  );
  // The router test harness runs on fake timers; step them so startup effects and loads can finish.
  for (let i = 0; i < 12; i++)
    await act(async () => {
      await Promise.resolve();
      jest.advanceTimersByTime(300);
    });
  const text = visibleText(screen.toJSON());
  spy.mockRestore();
  return { view, path: view.getPathname(), text, errors };
}

it('opens on the welcome screen on a fresh install, without asking for notifications behind it', async () => {
  mockAskPermission.mockClear();
  const { path, text, errors } = await start();
  expect(mockAskPermission).not.toHaveBeenCalled();
  expect(path).toBe('/');
  expect(text).toContain('Welcome to Yume');
  expect(text).not.toContain('Something went wrong');
  expect(errors).toEqual([]);
});

it('opens on Home inside the tabs on a phone that is already set up, asking once for notifications', async () => {
  mockAskPermission.mockClear();
  const { path, text, errors } = await start(async (db) => {
    await db.runAsync("INSERT INTO settings (key, value) VALUES ('has_onboarded', '1')");
  });
  expect(path).toBe('/');
  // The one screen, with no accounts yet.
  expect(text).toContain('Add your first account');
  expect(text).not.toContain('Something went wrong');
  expect(errors).toEqual([]);
  expect(mockAskPermission).toHaveBeenCalledTimes(1);
});

it('opens the real Activity screen from Home on the current week, and Back returns Home', async () => {
  const { view, errors } = await start(async (db) => {
    await db.runAsync("INSERT INTO settings (key, value) VALUES ('has_onboarded', '1')");
    await db.runAsync(
      "INSERT INTO accounts(id,type,name,currency,opening_balance_minor) VALUES ('bank','bank','Bank','INR',50000)"
    );
    await db.runAsync("INSERT INTO categories(id,name,kind) VALUES ('food','Food','expense')");
    await db.runAsync(
      "INSERT INTO transactions(id,type,account_id,category_id,amount_minor,date,note) VALUES ('tea','expense','bank','food',1200,?,'Morning tea')",
      [toLocalIsoDate(new Date())]
    );
  });
  expect(errors).toEqual([]);
  await act(async () => {
    fireEvent.press(screen.getByLabelText(/Open Activity$/));
  });
  expect(view.getPathname()).toBe('/transactions');
  const text = visibleText(screen.toJSON());
  expect(text).toContain('This week');
  expect(text).toContain('Spent this week');
  expect(text).toContain('Morning tea');
  expect(text).not.toContain('Updating…');
  expect(text).not.toContain('Something went wrong');
  await act(async () => {
    router.back();
  });
  expect(view.getPathname()).toBe('/');
});

it('opens Add Transaction directly on the requested type on the first Home shortcut press', async () => {
  const { view, errors } = await start(async (db) => {
    await db.runAsync("INSERT INTO settings (key, value) VALUES ('has_onboarded', '1')");
    await db.runAsync(
      "INSERT INTO accounts(id,type,name,currency,opening_balance_minor) VALUES ('bank','bank','Bank','INR',50000)"
    );
  });
  expect(errors).toEqual([]);
  await act(async () => {
    fireEvent.press(screen.getByLabelText('Add income'));
  });
  expect(view.getPathname()).toBe('/add-transaction');
  expect(screen.getByRole('tab', { name: 'Income' }).props.accessibilityState.selected).toBe(true);
  expect(screen.getByLabelText('7')).toBeTruthy();
  expect(visibleText(screen.toJSON())).not.toContain('Loading entry…');
});
