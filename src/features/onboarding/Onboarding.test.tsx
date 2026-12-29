/**
 * First-run account step: picked starter accounts are created with typed balances, a failure keeps the user
 * there to retry without duplicating, Skip always exits, and "I have a Yume backup" restores into the app. The
 * month step after it saves pay and rent (or nothing, when left blank) and then finishes.
 */
import { create, act, ReactTestRenderer, ReactTestInstance } from 'react-test-renderer';

// The first render loads React Native's component tree; on a cold parallel run (CI) that can exceed Jest's
// 5s default, so the timeout is generous.
jest.setTimeout(30000);

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('react-native-keyboard-controller', () => ({
  // The installed component's animated padding wins even when the keyboard is closed.
  KeyboardAvoidingView: ({ style, ...props }: any) => {
    const { View } = require('react-native');
    return <View {...props} style={[style, { paddingBottom: 0 }]} />;
  },
  KeyboardProvider: ({ children }: { children: unknown }) => children,
  useReanimatedKeyboardAnimation: () => ({ height: { get: () => 0 } }),
  useKeyboardState: () => false,
}));
let mockBottomInset = 0;
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: mockBottomInset, left: 0, right: 0 }),
}));
jest.mock('@/db/ledger', () => ({ createAccount: jest.fn() }));
jest.mock('./starterMonth', () => ({
  ...jest.requireActual('./starterMonth'),
  saveStarterMonth: jest.fn(async () => {}),
}));
jest.mock('@/components/ModalSheet', () => ({
  ModalSheet: ({ visible, children, footer }: { visible: boolean; children: any; footer?: any }) =>
    visible ? (
      <>
        {children}
        {footer}
      </>
    ) : null,
}));
const mockBackupFile: { current: string; size?: number } = { current: '' };
const mockReadBackup = jest.fn(async () => mockBackupFile.current);
jest.mock('expo-document-picker', () => ({
  getDocumentAsync: jest.fn(async () => ({ canceled: false, assets: [{ uri: 'file:///backup.json' }] })),
}));
jest.mock('expo-file-system', () => ({
  File: jest.fn().mockImplementation(() => ({ text: mockReadBackup, size: mockBackupFile.size })),
}));
jest.mock('@/lib/appLock', () => ({ withoutRelock: (fn: () => unknown) => fn() }));
jest.mock('@/lib/backup', () => ({
  ...jest.requireActual('@/lib/backup'),
  countMissingEntries: jest.fn(async () => 1),
  getCurrentSummary: jest.fn(async () => ({ entries: 0, lastEntryDate: null, accounts: 0, loans: 0 })),
}));
jest.mock('@/lib/safetyCopy', () => ({
  ...jest.requireActual('@/lib/safetyCopy'),
  restoreKeepingSafetyCopy: jest.fn(async () => ({ skippedColumns: [], undoAvailable: true })),
}));
jest.mock('@/lib/pushOnce', () => ({ pushOnce: jest.fn() }));
jest.mock('@/lib/restoreSync', () => ({ resyncAfterRestore: jest.fn(async () => {}) }));
jest.mock('@/db/settings', () => ({
  ...jest.requireActual('@/db/settings'),
  setHasOnboarded: jest.fn(async () => {}),
  setUserName: jest.fn(async () => {}),
}));

import { Onboarding } from './Onboarding';
import { createAccount } from '@/db/ledger';
import { setHasOnboarded } from '@/db/settings';
import { restoreKeepingSafetyCopy, SafetyCopyError } from '@/lib/safetyCopy';
import { getCurrentSummary } from '@/lib/backup';
import { resyncAfterRestore } from '@/lib/restoreSync';
import { showAlert } from '@/components/AppDialog';
import { saveStarterMonth } from './starterMonth';

const createAccountMock = createAccount as jest.Mock;
const saveMonthMock = saveStarterMonth as jest.Mock;
// Every string a Text shows, including one that sits beside a nested Text ("₹42,000" before " a month").
const shownText = (tree: ReactTestRenderer) =>
  tree.root
    .findAll((n) => n.props.children != null)
    .flatMap((n) => [n.props.children].flat())
    .filter((c): c is string => typeof c === 'string');

async function render(onDone = jest.fn()) {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<Onboarding onDone={onDone} />);
  });
  return tree;
}

const cta = (tree: ReactTestRenderer) =>
  tree.root.find((n) => n.props.testID === 'onboarding-cta' && n.props.onPress);
const byLabel = (tree: ReactTestRenderer, label: string) =>
  tree.root.find((n) => n.props.accessibilityLabel === label && (n.props.onPress || n.props.onChangeText));

it('keeps first-install actions above three-button navigation and lets the number pad own its inset', async () => {
  mockBottomInset = 48;
  const { StyleSheet } = require('react-native');
  const tree = await render();
  const avoidingStyle = () =>
    StyleSheet.flatten(
      tree.root.find((n) => typeof n.type === 'string' && n.props.behavior === 'padding').props.style
    );
  try {
    expect(avoidingStyle().marginBottom).toBe(48);
    await act(async () =>
      tree.root
        .find(
          (n) => typeof n.type === 'string' && n.props.accessibilityLabel === 'Bank account current balance'
        )
        .props.onFocus({})
    );
    expect(avoidingStyle().marginBottom).toBe(0);
    expect(
      tree.root.findAll(
        (n) => typeof n.type === 'string' && StyleSheet.flatten(n.props.style)?.paddingBottom === 60
      )
    ).toHaveLength(1);
  } finally {
    act(() => tree.unmount());
    mockBottomInset = 0;
  }
});

/**
 * The CTA fires its async work without returning it, so awaiting onPress doesn't wait. One macrotask lets
 * every queued promise (mocks resolve immediately) settle before asserting.
 */
async function press(node: ReactTestInstance) {
  await act(async () => {
    await node.props.onPress();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

// Loads RN's lazily-required components once up front with a generous budget: a cold parallel run can outlast
// a test's limit.
beforeAll(async () => {
  createAccountMock.mockResolvedValue({});
  const tree = await render();
  await act(async () => {
    tree.unmount();
  });
}, 180000);

describe('Onboarding account step', () => {
  beforeEach(() => {
    createAccountMock.mockReset();
    createAccountMock.mockResolvedValue({});
    (setHasOnboarded as jest.Mock).mockClear();
    saveMonthMock.mockReset();
    saveMonthMock.mockResolvedValue(undefined);
  });

  it('with no account picked, finishes without creating any', async () => {
    const onDone = jest.fn();
    const tree = await render(onDone);
    await press(byLabel(tree, 'Bank account'));
    await press(byLabel(tree, 'Cash'));
    await press(cta(tree));
    expect(createAccountMock).not.toHaveBeenCalled();
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('with pay typed and no account picked, says so instead of dropping it', async () => {
    const onDone = jest.fn();
    const tree = await render(onDone);
    await press(byLabel(tree, 'Bank account'));
    await press(byLabel(tree, 'Cash'));
    await act(async () => {
      byLabel(tree, 'Take-home pay a month').props.onChangeText('60000');
    });
    await press(cta(tree));
    expect(onDone).not.toHaveBeenCalled();
    expect(saveMonthMock).not.toHaveBeenCalled();
    expect(shownText(tree)).toContain('Tick an account above for this to go into, or clear the amounts');
    await press(byLabel(tree, 'Bank account'));
    await press(cta(tree));
    expect(saveMonthMock).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('goes round from the 1st to the 31st when stepping a day', async () => {
    const tree = await render();
    await act(async () => {
      byLabel(tree, 'Take-home pay a month').props.onChangeText('60000');
    });
    await press(byLabel(tree, 'Earlier pay day'));
    expect(shownText(tree)).toContain('31st');
    await press(byLabel(tree, 'Later pay day'));
    expect(shownText(tree)).toContain('1st');
  });

  it('saves pay and rent with their days, shows what is left, then finishes', async () => {
    const onDone = jest.fn();
    const tree = await render(onDone);
    await act(async () => {
      byLabel(tree, 'Take-home pay a month').props.onChangeText('60000');
      byLabel(tree, 'Rent a month').props.onChangeText('18000');
    });
    await press(byLabel(tree, 'Later rent day'));
    await press(byLabel(tree, 'Later rent day'));
    const text = shownText(tree);
    expect(text.some((t) => t.includes('₹42,000 left after rent · about ₹1,400 a day'))).toBe(true);
    expect(text).toEqual(expect.arrayContaining(['1st', '7th', 'Yume asks before saving these each month.']));
    await press(cta(tree));
    expect(saveMonthMock).toHaveBeenCalledWith(
      { payMinor: 6000000, payDay: 1, rentMinor: 1800000, rentDay: 7 },
      undefined,
      expect.any(Set)
    );
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('without rent, says what a month leaves and not “after rent”', async () => {
    const tree = await render();
    await act(async () => {
      byLabel(tree, 'Take-home pay a month').props.onChangeText('60000');
    });
    expect(shownText(tree)).toContain('₹60,000 a month · about ₹2,000 a day');
  });

  it('gives the pay and rent amounts a line of their own at large text sizes', async () => {
    const { StyleSheet } = require('react-native');
    const size = jest.spyOn(require('react-native'), 'useWindowDimensions');
    const width = async (fontScale: number) => {
      size.mockReturnValue({ width: 393, height: 852, scale: 3, fontScale });
      const tree = await render();
      const found = StyleSheet.flatten(byLabel(tree, 'Take-home pay a month').props.style).width;
      act(() => tree.unmount());
      return found;
    };
    try {
      expect(await width(1)).toBe(104);
      expect(await width(2)).toBe('auto');
    } finally {
      size.mockRestore();
    }
  });

  it('before any pay is typed, the result card asks for it', async () => {
    const tree = await render();
    expect(shownText(tree)).toContain('Add your pay to see what is left each month.');
  });

  it('a failed save of the month stays on the page, and Skip setup still finishes', async () => {
    const onDone = jest.fn();
    saveMonthMock.mockRejectedValueOnce(new Error('disk full.'));
    const tree = await render(onDone);
    await act(async () => {
      byLabel(tree, 'Take-home pay a month').props.onChangeText('60000');
    });
    await press(cta(tree));
    expect(onDone).not.toHaveBeenCalled();
    expect(shownText(tree).some((t) => t.startsWith('Couldn’t save that'))).toBe(true);
    await press(cta(tree));
    // The retry is told what the first try already saved.
    expect(saveMonthMock.mock.calls.at(-1)![2]).toBe(saveMonthMock.mock.calls.at(-2)![2]);
    onDone.mockClear();
    await press(byLabel(tree, 'Skip setup'));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('creates starter accounts once when Get started is pressed twice before rerender', async () => {
    const onDone = jest.fn();
    const tree = await render(onDone);
    let release!: () => void;
    createAccountMock.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          release = resolve;
        })
    );
    const start = cta(tree).props.onPress;
    await act(async () => {
      start();
      start();
    });
    expect(createAccountMock).toHaveBeenCalledTimes(1);
    await act(async () => {
      release();
    });
    expect(createAccountMock.mock.calls.map((call) => call[0].name)).toEqual(['Bank account', 'Cash']);
    expect(onDone).toHaveBeenCalledTimes(1);
    act(() => tree.unmount());
  });

  it('creates the picked accounts with their typed balance, then finishes', async () => {
    const onDone = jest.fn();
    const tree = await render(onDone);

    await press(byLabel(tree, 'UPI wallet')); // off by default — turn it on
    await act(async () => {
      byLabel(tree, 'Bank account current balance').props.onChangeText('42500');
    });
    await press(cta(tree));

    expect(createAccountMock.mock.calls.map((c) => c[0])).toEqual([
      { name: 'Bank account', type: 'bank', openingBalanceMinor: 4250000 },
      { name: 'Cash', type: 'cash', openingBalanceMinor: 0 },
      { name: 'UPI wallet', type: 'wallet', openingBalanceMinor: 0 },
    ]);
    expect(saveMonthMock).not.toHaveBeenCalled(); // month left blank: nothing to save
    expect(setHasOnboarded).toHaveBeenCalledWith(true);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('an unpicked account is not created', async () => {
    const tree = await render();
    await press(byLabel(tree, 'Cash')); // on by default — turn it off
    await press(cta(tree));
    expect(createAccountMock.mock.calls.map((c) => c[0].name)).toEqual(['Bank account']);
  });

  it('on a failure it stays on the step, and a retry never creates the same account twice', async () => {
    const onDone = jest.fn();
    createAccountMock.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error('disk full'));
    const tree = await render(onDone);

    await press(cta(tree));
    expect(onDone).not.toHaveBeenCalled();
    const shown = tree.root.findAll((n) => typeof n.props.children === 'string').map((n) => n.props.children);
    expect(shown.some((t: string) => t.startsWith('Couldn’t add every account'))).toBe(true);

    await press(cta(tree)); // retry
    expect(createAccountMock.mock.calls.map((c) => c[0].name)).toEqual(['Bank account', 'Cash', 'Cash']);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('Skip setup always finishes without creating anything', async () => {
    const onDone = jest.fn();
    const tree = await render(onDone);
    await press(byLabel(tree, 'Skip setup'));
    expect(createAccountMock).not.toHaveBeenCalled();
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});

describe('Onboarding restore from a backup', () => {
  const backup = {
    formatVersion: 1,
    exportedAt: '2026-09-20T08:00:00.000Z',
    tables: {
      accounts: [{ id: 'a1' }],
      transactions: [{ date: '2026-09-19' }, { date: '2026-09-18' }],
      loans: [],
    },
  };
  const titled = (tree: ReactTestRenderer, title: string) =>
    tree.root.find((n) => n.props.title === title && typeof n.props.onPress === 'function');

  beforeEach(() => {
    mockBackupFile.current = JSON.stringify(backup);
    (setHasOnboarded as jest.Mock).mockClear();
  });

  it.each([
    { accounts: 1, loans: 0 },
    { accounts: 0, loans: 1 },
  ])('keeps existing accounts/loans when a recovery copy fails: %j', async (existing) => {
    jest.mocked(getCurrentSummary).mockResolvedValueOnce({ entries: 0, lastEntryDate: null, ...existing });
    jest.mocked(restoreKeepingSafetyCopy).mockRejectedValueOnce(new SafetyCopyError('copy failed'));
    const onDone = jest.fn();
    const tree = await render(onDone);
    await press(byLabel(tree, 'I have a Yume backup'));
    await press(titled(tree, 'Restore this backup'));
    expect(restoreKeepingSafetyCopy).toHaveBeenCalledTimes(1);
    expect(onDone).not.toHaveBeenCalled();
    act(() => tree.unmount());
  });

  it('checks existing entries even when the backup timestamp is unknown', async () => {
    mockBackupFile.current = JSON.stringify({ ...backup, exportedAt: 'unknown' });
    jest
      .mocked(getCurrentSummary)
      .mockResolvedValueOnce({ entries: 2, accounts: 1, loans: 0, lastEntryDate: null });
    const tree = await render();
    await press(byLabel(tree, 'I have a Yume backup'));
    const preview = tree.root.find((n) => n.props.preview?.backup && !!n.props.onRestore).props.preview;
    expect(preview).toMatchObject({ lostCount: 1, exportedAt: '' });
    act(() => tree.unmount());
  });

  it('previews the picked backup, restores it and skips the setup', async () => {
    const onDone = jest.fn();
    const tree = await render(onDone);
    await press(byLabel(tree, 'I have a Yume backup'));
    const texts = tree.root.findAll((n) => typeof n.props.children === 'string').map((n) => n.props.children);
    expect(texts.some((t: string) => t.startsWith('2 entries'))).toBe(true);

    await press(titled(tree, 'Restore this backup'));
    expect(restoreKeepingSafetyCopy).toHaveBeenCalledWith(backup);
    expect(resyncAfterRestore).toHaveBeenCalled();
    expect(setHasOnboarded).toHaveBeenCalledWith(true);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(createAccountMock).not.toHaveBeenCalled();
    // The old phone's backup folder doesn't come along: ask for one here.
    const [, message, buttons] = jest.mocked(showAlert).mock.calls.find((c) => c[0] === 'Restore complete')!;
    expect(message).toContain('no backup folder yet');
    buttons!.find((b) => b.text === 'Choose folder')!.onPress!();
    expect(require('@/lib/pushOnce').pushOnce).toHaveBeenCalledWith('/backup');
  });

  it('says when part of the backup could not come over', async () => {
    jest.mocked(restoreKeepingSafetyCopy).mockResolvedValueOnce({
      skippedColumns: ['transactions.mood'],
      emptiedTables: [],
      undoAvailable: true,
    });
    const tree = await render();
    await press(byLabel(tree, 'I have a Yume backup'));
    await press(titled(tree, 'Restore this backup'));
    expect(showAlert).toHaveBeenCalledWith(
      'Restore complete',
      expect.stringContaining('transactions.mood'),
      expect.any(Array)
    );
  });

  it('still finishes onboarding when the post-restore resync throws', async () => {
    (resyncAfterRestore as jest.Mock).mockRejectedValueOnce(new Error('resync failed'));
    const onDone = jest.fn();
    const tree = await render(onDone);
    await press(byLabel(tree, 'I have a Yume backup'));
    await press(titled(tree, 'Restore this backup'));
    expect(restoreKeepingSafetyCopy).toHaveBeenCalledWith(backup);
    expect(setHasOnboarded).toHaveBeenCalledWith(true);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('closing the preview leaves the user on onboarding with nothing restored', async () => {
    const onDone = jest.fn();
    const tree = await render(onDone);
    await press(byLabel(tree, 'I have a Yume backup'));
    // The sheet's ✕ (or a tap outside it) — there's no Cancel button any more.
    await act(async () => {
      tree.root.find((n) => typeof n.props.onCancel === 'function').props.onCancel();
    });
    expect(restoreKeepingSafetyCopy).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
    expect(tree.root.findAll((n) => n.props.title === 'Restore this backup')).toHaveLength(0);
  });

  it('says so when the file isn’t a backup, and restores nothing', async () => {
    const alert = jest.mocked(showAlert);
    mockBackupFile.current = '{"hello": 1}';
    const tree = await render();
    await press(byLabel(tree, 'I have a Yume backup'));
    expect(alert).toHaveBeenCalledWith(
      'Couldn’t open that backup',
      expect.stringContaining('isn’t a Yume backup')
    );
    expect(tree.root.findAll((n) => n.props.title === 'Restore this backup')).toHaveLength(0);
    alert.mockRestore();
  });

  it('rejects an oversized file without reading it when the picker omits its size', async () => {
    mockBackupFile.size = 151 * 1024 * 1024;
    try {
      const tree = await render();
      await press(byLabel(tree, 'I have a Yume backup'));
      expect(showAlert).toHaveBeenCalledWith(
        'Couldn’t open that backup',
        expect.stringContaining('too large')
      );
      expect(mockReadBackup).not.toHaveBeenCalled();
      expect(restoreKeepingSafetyCopy).not.toHaveBeenCalled();
      act(() => tree.unmount());
    } finally {
      mockBackupFile.size = undefined;
    }
  });

  it('is offered under Get started', async () => {
    const tree = await render();
    const buttons = tree.root
      .findAll((n) => typeof n.props.onPress === 'function')
      .map((n) => n.props.testID ?? n.props.accessibilityLabel);
    const start = buttons.indexOf('onboarding-cta');
    expect(start).toBeGreaterThanOrEqual(0);
    expect(buttons.lastIndexOf('I have a Yume backup')).toBeGreaterThan(start);
  });
});
