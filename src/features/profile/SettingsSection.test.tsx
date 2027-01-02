/**
 * Profile's Settings tab: appearance choices, safety status and grouped preferences retain their actions.
 */
import { create, act, ReactTestRenderer } from 'react-test-renderer';
import { Linking, StyleSheet, Text } from 'react-native';

jest.setTimeout(30000);

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
// Presses follow each other faster than a real double tap would be told apart.
jest.mock('@/lib/pushOnce', () => ({
  pushOnce: (href: string) => require('expo-router').router.push(href),
}));
jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, [cb]),
}));
jest.mock('expo-application', () => ({ nativeApplicationVersion: '1.4.0' }));
jest.mock('@/components/YumeLogo', () => ({ YumeLogo: () => null }));
// The real switch animates its knob after every render; only its value and onChange matter here.
jest.mock('@/components/ToggleSwitch', () => ({ ToggleSwitch: () => null }));

const mockReadWidgets = jest.fn(async () => false);
const mockSetWidgets = jest.fn<Promise<void>, [boolean]>(async () => {});
jest.mock('@/widgets/notifyWidgets', () => ({ refreshAllWidgets: jest.fn() }));
const mockBackupResult = jest.fn();
const mockSetCurrency = jest.fn<Promise<void>, [string]>(async () => {});
jest.mock('@/db/settings', () => ({
  getAddStyle: async () => 'form',
  setAddStyle: async () => {},
  getHideWidgetValues: () => mockReadWidgets(),
  setHideWidgetValues: (value: boolean) => mockSetWidgets(value),
  SUPPORTED_CURRENCIES: [
    { code: 'INR', label: 'Indian Rupee' },
    { code: 'USD', label: 'US Dollar' },
  ],
  getDefaultCurrency: async () => 'INR',
  setDefaultCurrency: (code: string) => mockSetCurrency(code),
  getNotificationPrefs: async () => ({
    morningEnabled: true,
    eveningEnabled: false,
    overspendAlerts: true,
    billAlerts: false,
    suuCheckins: true,
  }),
  getLastLocalBackupResult: () => mockBackupResult(),
  getLastOffPhoneCopyAt: async () => mockOffPhone,
  isDefaultCurrencyLocked: async () => mockCurrencyLocked,
}));
let mockOffPhone: string | null = null;
let mockCurrencyLocked = false;
let mockPermitted = true;
jest.mock('@/lib/notifications', () => ({
  getNotificationDeliveryStatus: async () => ({ permitted: mockPermitted, channelBlocked: false }),
}));
const mockTidyReport = { repeats: [] as unknown[], startingBalances: [] as unknown[] };
jest.mock('@/db/tidyUp', () => ({
  getTidyUpReport: async () => mockTidyReport,
  tidyUpCount: (r: typeof mockTidyReport) => r.repeats.length + r.startingBalances.length,
}));
const mockDeviceSecured = jest.fn();
const mockAuthenticate = jest.fn(async () => true);
jest.mock('@/lib/appLock', () => ({
  isDeviceSecured: () => mockDeviceSecured(),
  authenticate: () => mockAuthenticate(),
}));
const mockLock = { lockEnabled: true, setLockEnabled: jest.fn() };
jest.mock('@/lib/AppLockContext', () => ({ useAppLock: () => mockLock }));
jest.mock('@/theme/PrivacyContext', () => ({
  usePrivacy: () => ({ hideAmounts: false, toggleHideAmounts: jest.fn() }),
}));
const mockSetPreference = jest.fn(async () => {});
let mockPreference = 'system';
jest.mock('@/theme/AppearanceContext', () => ({
  useAppearance: () => ({ preference: mockPreference, scheme: 'light', setPreference: mockSetPreference }),
}));

import { SettingsSection, daysAgoLabel } from './SettingsSection';
import { router } from 'expo-router';
import { showAlert } from '@/components/AppDialog';

const daysAgo = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(12, 0, 0, 0);
  return d.toISOString();
};

async function render() {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<SettingsSection />);
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0)); // let the load settle
  });
  return tree;
}

const texts = (tree: ReactTestRenderer) =>
  tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));

/** Presses the first pressable whose accessibility label, or own text, is `label`. */
async function press(tree: ReactTestRenderer, label: string) {
  const node = tree.root.find(
    (n) =>
      typeof n.props.onPress === 'function' &&
      (n.props.accessibilityLabel === label ||
        n.findAllByType(Text).some((t) => [].concat(t.props.children).join('') === label))
  );
  await act(async () => {
    await node.props.onPress();
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockLock.lockEnabled = true;
  mockCurrencyLocked = false;
  mockPermitted = true;
  mockOffPhone = null;
  mockBackupResult.mockResolvedValue({ at: daysAgo(1), ok: true, sizeBytes: 1000 });
});

// Loads React Native's lazily-required components once, up front, with a
// generous budget — on a cold run their first load can outlast one test's.
beforeAll(async () => {
  mockBackupResult.mockResolvedValue(null);
  await render();
}, 180000);

function finishClosing(tree: ReactTestRenderer, label: string) {
  const panel = tree.root.findAll(
    (node) =>
      node.props.pointerEvents === 'none' &&
      node.props.accessibilityElementsHidden === true &&
      node.findAllByType(Text).some((text) => text.props.children === label)
  )[0];
  expect(panel.props.importantForAccessibility).toBe('no-hide-descendants');
  act(() => jest.advanceTimersByTime(500));
  expect(texts(tree)).not.toContain(label);
}

describe('Profile · Settings section', () => {
  afterEach(() => jest.useRealTimers());
  it('does not report Never backed up when the backup status read fails, and offers Retry', async () => {
    mockBackupResult.mockRejectedValueOnce(new Error('offline'));
    const tree = await render();
    expect(texts(tree)).not.toContain('Never backed up');
    expect(texts(tree)).toContain('Some settings couldn’t be read');
    await press(tree, 'Retry');
    expect(texts(tree)).toContain('No copy outside this phone yet');
    act(() => tree.unmount());
  });
  it('stays quiet about backups when the last one worked', async () => {
    const shown = texts(await render());
    expect(shown).not.toContain('Backup failed');
    expect(shown).not.toContain('Back up soon');
    expect(shown).not.toContain('Never backed up');
    expect(shown).toContain('No copy outside this phone yet');
  });

  it('asks for a fresh backup once the last one is a week old', async () => {
    mockBackupResult.mockResolvedValue({ at: daysAgo(9), ok: true });
    const tree = await render();
    // The label says it is due and the figure says when, so the line under them says only where the copies are.
    expect(texts(tree)).toEqual(
      expect.arrayContaining([
        'Back up soon',
        '9 days ago',
        'No copy outside this phone yet',
        'Backup & restore',
      ])
    );
    expect(texts(tree).join('|')).not.toMatch(/Last backup 9 days ago/);
    mockBackupResult.mockResolvedValue({ at: daysAgo(1), ok: true });
    act(() => tree.unmount());
  });

  it('says a backup failed, and opens Backup & restore from its button', async () => {
    mockBackupResult.mockResolvedValue({ at: daysAgo(0), ok: false, error: 'folder gone' });
    const tree = await render();
    expect(texts(tree)).toContain('Last backup failed · tap to check');
    await press(tree, 'Backup & restore');
    expect(router.push).toHaveBeenCalledWith('/backup');
  });

  it('shows when there has never been a backup', async () => {
    mockBackupResult.mockResolvedValue(null);
    const tree = await render();
    expect(texts(tree)).toContain('Never backed up');
    await press(tree, 'Backup & restore');
    expect(router.push).toHaveBeenCalledWith('/backup');
  });

  it('turns unlock on from its row when the device is secured', async () => {
    mockLock.lockEnabled = false;
    mockDeviceSecured.mockResolvedValue(true);
    const tree = await render();
    const { ToggleSwitch } = require('@/components/ToggleSwitch');
    const toggle = tree.root
      .findAllByType(ToggleSwitch)
      .find((node) => node.props.accessibilityLabel === 'App lock')!;
    await act(async () => {
      await toggle.props.onChange(true);
    });
    // Asked before the lock, which takes this screen away for a moment; either answer turns it on.
    expect(mockLock.setLockEnabled).not.toHaveBeenCalled();
    const [title, , answers] = jest.mocked(showAlert).mock.calls.at(-1)!;
    expect(title).toBe('Hide widget details too?');
    act(() => answers!.find((b) => b.text === 'Keep showing')!.onPress!());
    expect(mockLock.setLockEnabled).toHaveBeenCalledWith(true);
    expect(mockSetWidgets).not.toHaveBeenCalled();

    mockLock.setLockEnabled.mockClear();
    await act(async () => answers!.find((b) => b.text === 'Hide details')!.onPress!());
    expect(mockSetWidgets).toHaveBeenCalledWith(true);
    expect(mockLock.setLockEnabled).toHaveBeenCalledWith(true);
    // Hidden already: nothing to ask.
    jest.mocked(showAlert).mockClear();
    await act(async () => {
      await toggle.props.onChange(true);
    });
    expect(showAlert).not.toHaveBeenCalled();
  });

  describe('offering to hide widget details with the lock', () => {
    const lockSwitch = (tree: ReactTestRenderer) =>
      tree.root
        .findAllByType(require('@/components/ToggleSwitch').ToggleSwitch)
        .find((node) => node.props.accessibilityLabel === 'App lock')!;
    const asked = () =>
      jest.mocked(showAlert).mock.calls.filter(([title]) => title === 'Hide widget details too?');
    beforeEach(() => {
      mockLock.lockEnabled = false;
      mockDeviceSecured.mockResolvedValue(true);
    });

    it('asks once for a double tap', async () => {
      const tree = await render();
      await act(async () => {
        const { onChange } = lockSwitch(tree).props;
        await Promise.all([onChange(true), onChange(true)]);
      });
      expect(asked()).toHaveLength(1);
      expect(mockLock.setLockEnabled).not.toHaveBeenCalled();
    });

    it('still asks when the widget setting could not be read, and turns the lock on when hiding fails', async () => {
      mockReadWidgets.mockRejectedValueOnce(new Error('busy')).mockRejectedValueOnce(new Error('busy'));
      const tree = await render();
      await act(async () => lockSwitch(tree).props.onChange(true));
      expect(asked()).toHaveLength(1);
      mockSetWidgets.mockRejectedValueOnce(new Error('write failed'));
      await act(async () => asked()[0][2]!.find((b) => b.text === 'Hide details')!.onPress!());
      expect(showAlert).toHaveBeenLastCalledWith('Couldn’t change widget privacy', 'write failed');
      expect(mockLock.setLockEnabled).toHaveBeenCalledWith(true);
    });

    it('asks nothing when the details are hidden already, or when the lock goes off', async () => {
      mockReadWidgets.mockResolvedValueOnce(true);
      const tree = await render();
      await act(async () => lockSwitch(tree).props.onChange(true));
      expect(mockLock.setLockEnabled).toHaveBeenCalledWith(true);
      mockLock.lockEnabled = true;
      await act(async () => lockSwitch(tree).props.onChange(false));
      expect(mockLock.setLockEnabled).toHaveBeenLastCalledWith(false);
      expect(asked()).toHaveLength(0);
    });
  });

  it('leads with privacy, then the places to manage and the look', async () => {
    const shown = texts(await render());
    const order = ['Privacy', 'Manage', 'Look and feel', 'Yume · v1.4.0'].map((g) => shown.indexOf(g));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it('keeps About behind the footer link until it is opened', async () => {
    const tree = await render();
    expect(texts(tree)).not.toContain('Works offline. No sign-up, no server.');
    await press(tree, 'About Yume');
    expect(texts(tree)).toContain('Works offline. No sign-up, no server.');
    jest.useFakeTimers();
    await press(tree, 'About Yume');
    finishClosing(tree, 'Works offline. No sign-up, no server.');
  });

  it('opens the website and the privacy policy from About, and says when a link can’t be opened', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const tree = await render();
    await press(tree, 'About Yume');
    await press(tree, 'Website');
    expect(open).toHaveBeenLastCalledWith('https://hemuush.github.io/yume/');
    await press(tree, 'Privacy policy');
    expect(open).toHaveBeenLastCalledWith('https://hemuush.github.io/yume/privacy.html');
    open.mockRejectedValue(new Error('no browser'));
    await press(tree, 'Website');
    expect(showAlert).toHaveBeenLastCalledWith('Couldn’t open this link');
    open.mockRestore();
  });

  it('says notifications are off when the phone blocks them', async () => {
    mockPermitted = false;
    const shown = texts(await render());
    expect(shown).toContain('Off on this phone');
    expect(shown).not.toContain('3 of 7 on');
  });

  it('says why the currency can’t change, and opens no list', async () => {
    mockCurrencyLocked = true;
    const tree = await render();
    expect(texts(tree)).toContain('Can’t change while loans, goals, budgets or Friends & family use it');
    const currency = tree.root
      .findAllByType(require('@/components/SettingsRow').SettingsRow)
      .find((n) => n.props.label === 'Default currency')!;
    expect(currency.props.onPress).toBeUndefined();
    expect(texts(tree)).not.toContain('US Dollar');
  });

  it('keeps every setting row with its current value', async () => {
    const shown = texts(await render());
    expect(shown).toEqual(
      expect.arrayContaining([
        'Default currency',
        'INR',
        'App lock',
        'Hide amounts',
        'Notifications',
        '3 of 7 on',
        'Backup & restore',
        'No copy outside this phone yet',
        'Tidy up',
        'All tidy',
        'Yume · v1.4.0',
      ])
    );
  });

  it('changes the currency from the list that opens in place', async () => {
    const tree = await render();
    expect(texts(tree)).not.toContain('US Dollar');
    await press(tree, 'Default currency');
    jest.useFakeTimers();
    await press(tree, 'US Dollar');
    expect(mockSetCurrency).toHaveBeenCalledWith('USD');
    finishClosing(tree, 'US Dollar');
  });

  it('offers the colour mode as System, Light and Dark, and saves the one picked', async () => {
    mockPreference = 'system';
    const tree = await render();
    expect(texts(tree)).toEqual(expect.arrayContaining(['Colour mode', 'System', 'Light', 'Dark']));
    const chosen = tree.root.findByProps({ accessibilityLabel: 'System colour mode' });
    expect(chosen.props.accessibilityState.selected).toBe(true);
    await press(tree, 'Dark colour mode');
    expect(mockSetPreference).toHaveBeenCalledWith('dark');
  });

  it('says backed up on this phone, not safe, while the only copy is on it', async () => {
    const shown = texts(await render());
    expect(shown).toContain('Backed up on this phone');
    expect(shown).not.toContain('Your data is safe');
  });

  it('does not call the data safe on an old copy elsewhere', async () => {
    mockOffPhone = daysAgo(45);
    const shown = texts(await render());
    expect(shown).toContain('Backed up on this phone');
    expect(shown).toContain('Copy outside this phone 45 days ago');
  });

  it('names a copy elsewhere when there is no automatic backup', async () => {
    mockBackupResult.mockResolvedValue(null);
    mockOffPhone = daysAgo(1);
    const shown = texts(await render());
    expect(shown).toContain('Copy elsewhere yesterday · no automatic backup');
    expect(shown).not.toContain('Your data is safe');
  });

  it('opens with a safety card that says the data is safe, with one way to Backup & restore', async () => {
    mockBackupResult.mockReturnValue({ ok: true, at: new Date().toISOString() });
    mockOffPhone = daysAgo(3);
    const tree = await render();
    expect(texts(tree)).toContain('Copy outside this phone 3 days ago');
    expect(texts(tree)).toEqual(expect.arrayContaining(['Your data is safe', 'Backup & restore']));
    // Once: the card's button is the only way there from Settings.
    expect(texts(tree).filter((text) => text === 'Backup & restore')).toHaveLength(1);
    await press(tree, 'Backup & restore');
    expect(router.push).toHaveBeenLastCalledWith('/backup');
  });

  it('opens each linked tool from its own settings row', async () => {
    const tree = await render();
    const links = [
      ['Notifications', '/notification-settings'],
      ['Backup & restore', '/backup'],
      ['Recently deleted', '/recently-deleted'],
      ['Tidy up', '/tidy-up'],
    ];
    for (const [label, route] of links) {
      expect(texts(tree).filter((text) => text === label)).toHaveLength(1);
      await press(tree, label);
      expect(router.push).toHaveBeenLastCalledWith(route);
    }
  });

  it('keeps setting values and descriptions readable in enlarged layouts', async () => {
    const dimensions = jest.spyOn(require('react-native'), 'useWindowDimensions').mockReturnValue({
      width: 320,
      height: 844,
      scale: 1,
      fontScale: 2,
    });
    try {
      const tree = await render();
      const { SettingsRow } = require('@/components/SettingsRow');
      const currency = tree.root
        .findAllByType(SettingsRow)
        .find((n) => n.props.label === 'Default currency')!;
      const value = currency.findAllByType(Text).find((node) => node.props.children === 'INR');
      expect(StyleSheet.flatten(value?.props.style)).toMatchObject({ marginTop: 5 });
      expect(texts(tree).filter((text) => text === 'INR')).toHaveLength(1);
      expect(texts(tree)).toContain('New accounts and displayed amounts');
    } finally {
      dimensions.mockRestore();
    }
  });

  it('won’t turn the lock on when the phone itself has no screen lock', async () => {
    mockLock.lockEnabled = false;
    mockDeviceSecured.mockResolvedValue(false);
    const alert = jest.mocked(showAlert);
    const tree = await render();
    const toggle = tree.root.find(
      (n) => n.props.accessibilityLabel === 'App lock' && typeof n.props.onChange === 'function'
    );
    await act(async () => {
      await toggle.props.onChange(true);
    });
    expect(alert).toHaveBeenCalledWith('No screen lock found', expect.any(String));
    expect(mockLock.setLockEnabled).not.toHaveBeenCalled();
    alert.mockRestore();
  });

  it('reports a failed native security check without changing the lock preference', async () => {
    mockLock.lockEnabled = false;
    mockDeviceSecured.mockRejectedValue(new Error('Native check failed'));
    const tree = await render();
    const toggle = tree.root.find(
      (node) => node.props.accessibilityLabel === 'App lock' && typeof node.props.onChange === 'function'
    );
    await act(async () => {
      await toggle.props.onChange(true);
    });
    expect(showAlert).toHaveBeenCalledWith('Couldn’t check the device lock', 'Native check failed');
    expect(mockLock.setLockEnabled).not.toHaveBeenCalled();
  });

  it('counts what Tidy up has found, and opens it', async () => {
    mockTidyReport.repeats = [{}];
    const tree = await render();
    expect(texts(tree)).toContain('1 thing to check');
    await press(tree, 'Tidy up');
    expect(router.push).toHaveBeenCalledWith('/tidy-up');
    mockTidyReport.repeats = [];
  });
});

describe('daysAgoLabel', () => {
  const now = new Date(2026, 8, 26, 9, 0);
  it('says today, yesterday, or how many days ago, by calendar day', () => {
    expect(daysAgoLabel(new Date(2026, 8, 26, 0, 5).toISOString(), now)).toBe('today');
    expect(daysAgoLabel(new Date(2026, 8, 25, 23, 58).toISOString(), now)).toBe('yesterday');
    expect(daysAgoLabel(new Date(2026, 8, 22, 12).toISOString(), now)).toBe('4 days ago');
  });
});

it('persists widget privacy and refreshes placed widgets; failed writes retain the last value', async () => {
  const { ToggleSwitch } = require('@/components/ToggleSwitch');
  const { refreshAllWidgets } = require('@/widgets/notifyWidgets');
  const tree = await render();
  const toggle = () =>
    tree.root.findAllByType(ToggleSwitch).find((n) => n.props.accessibilityLabel === 'Hide widget details')!;
  await act(async () => toggle().props.onChange(true));
  expect(mockSetWidgets).toHaveBeenCalledWith(true);
  expect(toggle().props.value).toBe(true);
  expect(refreshAllWidgets).toHaveBeenCalledTimes(1);
  // With app lock on, showing the amounts again needs the phone's unlock: refused, nothing changes.
  mockAuthenticate.mockResolvedValueOnce(false);
  await act(async () => toggle().props.onChange(false));
  expect(mockSetWidgets).toHaveBeenCalledTimes(1);
  expect(toggle().props.value).toBe(true);
  mockSetWidgets.mockRejectedValueOnce(new Error('write failed'));
  await act(async () => toggle().props.onChange(false));
  expect(toggle().props.value).toBe(true);
  expect(refreshAllWidgets).toHaveBeenCalledTimes(1);
  expect(showAlert).toHaveBeenCalledWith('Couldn’t change widget privacy', 'write failed');
  act(() => tree.unmount());
});
