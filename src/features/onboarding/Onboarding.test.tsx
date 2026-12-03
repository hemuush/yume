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
  useKeyboardState: () => false,
}));
let mockBottomInset = 0;
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: mockBottomInset, left: 0, right: 0 }),
}));
jest.mock('@/components/SuuIllustration', () => ({ SuuIllustration: () => null }));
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
  getCurrentSummary: jest.fn(async () => ({ entries: 0, lastEntryDate: null, accounts: 0, loans: 0 })),
}));
jest.mock('@/lib/safetyCopy', () => ({
  ...jest.requireActual('@/lib/safetyCopy'),
  restoreKeepingSafetyCopy: jest.fn(async () => ({ skippedColumns: [], undoAvailable: true })),
}));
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
const shownText = (tree: ReactTestRenderer) =>
  tree.root.findAll((n) => typeof n.props.children === 'string').map((n) => n.props.children as string);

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
    await goToAccountStep(tree);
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

async function goToAccountStep(tree: ReactTestRenderer) {
  for (let i = 0; i < 4; i++) await press(cta(tree)); // 3 intro slides + the name step
}

// Loads RN's lazily-required components once up front with a generous budget: a cold parallel run can outlast
// a test's limit. Walks to the account step, whose inputs only render there; loading in-test timed out.
beforeAll(async () => {
  createAccountMock.mockResolvedValue({});
  const tree = await render();
  await goToAccountStep(tree);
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

  it('with no account picked, finishes from the accounts step without asking about the month', async () => {
    const onDone = jest.fn();
    const tree = await render(onDone);
    await goToAccountStep(tree);
    await press(byLabel(tree, 'Bank account'));
    await press(byLabel(tree, 'Cash'));
    await press(cta(tree));
    expect(createAccountMock).not.toHaveBeenCalled();
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('saves pay and rent with their days, shows what is left, then finishes', async () => {
    const onDone = jest.fn();
    const tree = await render(onDone);
    await goToAccountStep(tree);
    await press(cta(tree));
    await act(async () => {
      byLabel(tree, 'Take-home pay a month').props.onChangeText('60000');
      byLabel(tree, 'Rent a month').props.onChangeText('18000');
      byLabel(tree, 'Rent, day of the month').props.onChangeText('7');
    });
    expect(shownText(tree).some((t) => t.includes('42,000 left each month after rent'))).toBe(true);
    await press(cta(tree));
    expect(saveMonthMock).toHaveBeenCalledWith({
      payMinor: 6000000,
      payDay: 1,
      rentMinor: 1800000,
      rentDay: 7,
    });
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('a day outside 1 to 31 keeps the user on the month step', async () => {
    const onDone = jest.fn();
    const tree = await render(onDone);
    await goToAccountStep(tree);
    await press(cta(tree));
    await act(async () => {
      byLabel(tree, 'Take-home pay a month').props.onChangeText('60000');
      byLabel(tree, 'Take-home pay, day of the month').props.onChangeText('32');
    });
    await press(cta(tree));
    expect(saveMonthMock).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
    expect(shownText(tree)).toContain('Pick a day from 1 to 31.');
  });

  it('a failed save stays on the month step, and Skip this step still finishes', async () => {
    const onDone = jest.fn();
    saveMonthMock.mockRejectedValueOnce(new Error('disk full.'));
    const tree = await render(onDone);
    await goToAccountStep(tree);
    await press(cta(tree));
    await act(async () => {
      byLabel(tree, 'Take-home pay a month').props.onChangeText('60000');
    });
    await press(cta(tree));
    expect(onDone).not.toHaveBeenCalled();
    expect(shownText(tree).some((t) => t.startsWith('Couldn’t save that'))).toBe(true);
    await press(byLabel(tree, 'Skip this step'));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('creates starter accounts once when Get started is pressed twice before rerender', async () => {
    const onDone = jest.fn();
    const tree = await render(onDone);
    await goToAccountStep(tree);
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
    expect(shownText(tree)).toContain('Your month');
    await press(cta(tree));
    expect(onDone).toHaveBeenCalledTimes(1);
    act(() => tree.unmount());
  });

  it('creates the picked accounts with their typed balance, then moves on to the month', async () => {
    const onDone = jest.fn();
    const tree = await render(onDone);
    await goToAccountStep(tree);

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
    expect(onDone).not.toHaveBeenCalled();
    expect(shownText(tree)).toContain('Your month');
    await press(cta(tree)); // left blank: nothing to save
    expect(saveMonthMock).not.toHaveBeenCalled();
    expect(setHasOnboarded).toHaveBeenCalledWith(true);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('an unpicked account is not created', async () => {
    const tree = await render();
    await goToAccountStep(tree);
    await press(byLabel(tree, 'Cash')); // on by default — turn it off
    await press(cta(tree));
    expect(createAccountMock.mock.calls.map((c) => c[0].name)).toEqual(['Bank account']);
  });

  it('on a failure it stays on the step, and a retry never creates the same account twice', async () => {
    const onDone = jest.fn();
    createAccountMock.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error('disk full'));
    const tree = await render(onDone);
    await goToAccountStep(tree);

    await press(cta(tree));
    expect(onDone).not.toHaveBeenCalled();
    const shown = tree.root.findAll((n) => typeof n.props.children === 'string').map((n) => n.props.children);
    expect(shown.some((t: string) => t.startsWith('Couldn’t add every account'))).toBe(true);

    await press(cta(tree)); // retry
    expect(createAccountMock.mock.calls.map((c) => c[0].name)).toEqual(['Bank account', 'Cash', 'Cash']);
    await press(cta(tree)); // the month step, left blank
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('Skip on an intro slide jumps to the accounts step instead of finishing', async () => {
    const onDone = jest.fn();
    const tree = await render(onDone);
    await press(byLabel(tree, 'Skip to accounts'));
    expect(onDone).not.toHaveBeenCalled();
    expect(byLabel(tree, 'Skip accounts')).toBeTruthy();
  });

  it('Skip accounts always finishes without creating anything', async () => {
    const onDone = jest.fn();
    const tree = await render(onDone);
    await goToAccountStep(tree);
    await press(byLabel(tree, 'Skip accounts'));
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

  it('only offers it on the first slide', async () => {
    const tree = await render();
    await press(cta(tree));
    expect(tree.root.findAll((n) => n.props.accessibilityLabel === 'I have a Yume backup')).toHaveLength(0);
  });
});
