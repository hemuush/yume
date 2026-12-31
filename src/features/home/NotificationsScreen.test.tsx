/**
 * The Needs you screen: dismissing or snoozing hides the row at once, and puts it back (with an error) when
 * the write fails, instead of leaving a dismissal on screen that was never saved.
 */
import { create, act, ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';

jest.setTimeout(120000);

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: jest.fn() },
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, [cb]),
}));
jest.mock('@/lib/haptics', () => ({ haptics: { tap: jest.fn() } }));
jest.mock('@/components/AppHeader', () => ({ HeaderIconButton: () => null }));
jest.mock('@/theme/AccentContext', () => ({
  useAccent: () => ({ dot: '#F0876A', accent: '#A6B4F2', secondary: '#8FE8C8' }),
}));
const mockShowUndo = jest.fn();
jest.mock('@/components/UndoToast', () => ({ useUndoToast: () => ({ show: mockShowUndo }) }));
const mockShowAlert = jest.fn();
jest.mock('@/components/AppDialog', () => ({ showAlert: (...a: unknown[]) => mockShowAlert(...a) }));
jest.mock('@/features/home/NeedsYouRow', () => ({
  NeedsYouRow: () => null,
}));
const mockSpend: { pct: number | null; checkins: boolean; spent: number } = {
  pct: null,
  checkins: false,
  spent: 1000,
};
jest.mock('@/db/reports', () => ({
  getMonthToDateComparison: async () => ({
    expenseChangePct: mockSpend.pct,
    current: {
      expenseMinor: mockSpend.spent,
      incomeMinor: 0,
      categoryBreakdown: [],
      savingsContributionMinor: 0,
    },
    previous: {
      expenseMinor: mockSpend.spent,
      incomeMinor: 0,
      categoryBreakdown: [],
      savingsContributionMinor: 0,
    },
  }),
}));
jest.mock('@/db/ledger', () => ({ listAccounts: async () => [] }));
jest.mock('@/db/settings', () => ({
  getNotificationPrefs: async () => ({ suuCheckins: mockSpend.checkins }),
  getCachedHideSensitiveAmounts: () => false,
  getCachedCurrency: () => 'INR',
}));
const mockData = {
  loadNeedsYou: jest.fn(),
  dismissNeedsYou: jest.fn(),
  restoreNeedsYou: jest.fn(),
  snoozeBackupReminder: jest.fn(),
};
jest.mock('@/features/home/needsYouData', () => ({
  loadNeedsYou: (...a: unknown[]) => mockData.loadNeedsYou(...a),
  dismissNeedsYou: (...a: unknown[]) => mockData.dismissNeedsYou(...a),
  restoreNeedsYou: (...a: unknown[]) => mockData.restoreNeedsYou(...a),
  snoozeBackupReminder: (...a: unknown[]) => mockData.snoozeBackupReminder(...a),
}));

import { NeedsYouRow } from '@/features/home/NeedsYouRow';
import NeedsYouScreen from '../../../app/notifications';

const item = (key: string, over = {}) => ({
  key,
  tone: 'warn' as const,
  title: `Item ${key}`,
  detail: 'detail',
  action: 'budgets' as const,
  ...over,
});

async function render() {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<NeedsYouScreen />);
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  return tree;
}
const rows = (tree: ReactTestRenderer) => tree.root.findAllByType(NeedsYouRow);
const keys = (tree: ReactTestRenderer) => rows(tree).map((r) => r.props.item.key);

beforeEach(() => {
  jest.clearAllMocks();
  mockSpend.pct = null;
  mockSpend.checkins = false;
  mockData.loadNeedsYou.mockResolvedValue({
    shown: [item('a'), item('b', { snoozable: true, action: 'backup' }), item('c')],
    dismissed: [],
  });
  mockData.dismissNeedsYou.mockResolvedValue(undefined);
  mockData.restoreNeedsYou.mockResolvedValue(undefined);
  mockData.snoozeBackupReminder.mockResolvedValue(undefined);
});

// Warms React Native's lazily-required modules once, with a generous budget.
beforeAll(async () => {
  mockData.loadNeedsYou.mockResolvedValue({ shown: [], dismissed: [] });
  await render();
}, 180000);

it('dismisses a row, saves it, and offers Undo', async () => {
  const tree = await render();
  await act(async () => {
    await rows(tree)[1].props.onDismiss();
  });
  expect(keys(tree)).toEqual(['a', 'c']);
  expect(mockData.dismissNeedsYou).toHaveBeenCalledWith('b');
  expect(mockShowUndo).toHaveBeenCalledTimes(1);
  expect(mockShowAlert).not.toHaveBeenCalled();
});

it('puts a row back in its place, with an error and no Undo, when saving the dismissal fails', async () => {
  mockData.dismissNeedsYou.mockRejectedValue(new Error('disk full'));
  const tree = await render();
  await act(async () => {
    await rows(tree)[1].props.onDismiss();
  });
  expect(keys(tree)).toEqual(['a', 'b', 'c']);
  expect(mockShowAlert).toHaveBeenCalledWith('Couldn’t dismiss', expect.stringContaining('disk full'));
  expect(mockShowUndo).not.toHaveBeenCalled();
});

it('snoozes a row away, and brings it back if the snooze cannot be saved', async () => {
  const tree = await render();
  await act(async () => {
    await rows(tree)[1].props.onSnooze();
  });
  expect(keys(tree)).toEqual(['a', 'c']);

  mockData.snoozeBackupReminder.mockRejectedValue(new Error('locked'));
  const again = await render();
  await act(async () => {
    await rows(again)[1].props.onSnooze();
  });
  expect(keys(again)).toEqual(['a', 'b', 'c']);
  expect(mockShowAlert).toHaveBeenCalledWith('Couldn’t snooze', expect.stringContaining('locked'));
});

it.each(['onDismiss', 'onSnooze'] as const)(
  'saves %s once and offers one Undo when it is double tapped, and works again later',
  async (action) => {
    const write = action === 'onDismiss' ? mockData.dismissNeedsYou : mockData.snoozeBackupReminder;
    const tree = await render();
    const tap = rows(tree)[1].props[action];
    await act(async () => {
      await Promise.all([tap(), tap()]);
    });
    expect(write).toHaveBeenCalledTimes(1);
    expect(mockShowUndo).toHaveBeenCalledTimes(1);
    // Undo brings the row back, and it can be put away again.
    await act(async () => {
      await tap();
    });
    expect(write).toHaveBeenCalledTimes(2);
  }
);

it('puts the most urgent item in the top card, and groups the rest by urgency', async () => {
  mockData.loadNeedsYou.mockResolvedValue({
    shown: [item('a', { tone: 'urgent' }), item('b'), item('c'), item('d', { tone: 'info' })],
    dismissed: [],
  });
  const tree = await render();
  const shown = tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));
  expect(shown).toEqual(expect.arrayContaining(['1 now', '2 soon', '1 later', 'Coming up', 'When you can']));
  // The only urgent item is in the card, so no Do first group repeats it.
  expect(shown).not.toContain('Do first');
  expect(rows(tree).map((r) => !!r.props.featured)).toEqual([true, false, false, false]);
});

it('totals the loan EMI and card bills, and counts instead when there is nothing to pay', async () => {
  const texts = async () =>
    (await render()).root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));
  mockData.loadNeedsYou.mockResolvedValue({
    shown: [
      item('e', { tone: 'urgent', action: 'loans', amountMinor: 1840000 }),
      item('c', { action: 'payCard', amountMinor: 625000 }),
      item('m', { tone: 'info', action: 'recurring', amountMinor: 49900 }),
    ],
    dismissed: [],
  });
  const paying = await texts();
  expect(paying).toContain('To pay soon, card bills included');
  expect(paying.some((t) => t.includes('24,650'))).toBe(true);
  mockData.loadNeedsYou.mockResolvedValue({ shown: [item('b'), item('d')], dismissed: [] });
  const counting = await texts();
  expect(counting).toEqual(expect.arrayContaining(['Needs you', '2', 'things need you']));
});

it('leaves a card bill in another currency out of the total', async () => {
  mockData.loadNeedsYou.mockResolvedValue({
    shown: [
      item('e', { action: 'loans', amountMinor: 1840000 }),
      item('c', { action: 'payCard', amountMinor: 5000, currency: 'USD' }),
    ],
    dismissed: [],
  });
  const shown = (await render()).root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));
  expect(shown.some((t) => t.includes('18,400'))).toBe(true);
  expect(shown.some((t) => t.includes('18,450'))).toBe(false);
});

it('keeps the newest list when an older read finishes after it', async () => {
  let finishOld!: (value: unknown) => void;
  mockData.loadNeedsYou.mockReturnValueOnce(new Promise((resolve) => (finishOld = resolve)));
  const tree = await render();
  mockData.loadNeedsYou.mockResolvedValue({ shown: [item('new')], dismissed: [] });
  await act(async () => {
    require('@/lib/dataEvents').emitTransactionsChanged();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  expect(keys(tree)).toEqual(['new']);
  await act(async () => {
    finishOld({ shown: [item('old')], dismissed: [] });
  });
  expect(keys(tree)).toEqual(['new']);
});

it('when nothing needs you, says so and links to what Yume mentions', async () => {
  mockData.loadNeedsYou.mockResolvedValue({ shown: [], dismissed: [] });
  const { router } = require('expo-router');
  const tree = await render();
  const shown = tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));
  expect(shown).toContain('All caught up');
  act(() =>
    tree.root.find((n) => n.props.title === 'Notification settings' && n.props.onPress).props.onPress()
  );
  expect(router.push).toHaveBeenCalledWith('/notification-settings');
});

it('groups what needs you by urgency, most pressing first', async () => {
  mockData.loadNeedsYou.mockResolvedValue({
    shown: [item('i', { tone: 'info' }), item('u', { tone: 'urgent' }), item('w')],
    dismissed: [],
  });
  const tree = await render();
  expect(keys(tree)).toEqual(['u', 'w', 'i']);
  const shown = tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));
  expect(shown).toEqual(expect.arrayContaining(['Coming up', 'When you can']));
});

it('shows a retry instead of an empty-state reassurance when alert sources are unavailable', async () => {
  mockData.loadNeedsYou.mockResolvedValue({ shown: [], dismissed: [], incomplete: true });
  const tree = await render();
  const shown = tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));
  expect(shown).toContain('Some updates couldn’t load');
  expect(shown).not.toContain('All caught up');
});

describe('Suu’s check-in about spending', () => {
  // Only the date is faked, so the screen's own promises and timers still run.
  const onDay = (day: number) =>
    jest.useFakeTimers({
      now: new Date(2026, 10, day, 12),
      doNotFake: [
        'hrtime',
        'nextTick',
        'performance',
        'queueMicrotask',
        'requestAnimationFrame',
        'cancelAnimationFrame',
        'requestIdleCallback',
        'cancelIdleCallback',
        'setImmediate',
        'clearImmediate',
        'setInterval',
        'clearInterval',
        'setTimeout',
        'clearTimeout',
      ],
    });
  afterEach(() => jest.useRealTimers());
  const shownText = (tree: ReactTestRenderer) =>
    tree.root.findAllByType(Text).map((t) => [].concat(t.props.children as never).join(''));

  it('compares with the same point last month, not all of last month, so it cannot praise a month that has barely begun', async () => {
    onDay(12);
    mockSpend.checkins = true;
    mockSpend.pct = -20;
    const less = shownText(await render());
    expect(less.some((t) => t.includes('less than at this point last month'))).toBe(true);
    expect(less.some((t) => t.endsWith('less than last month.'))).toBe(false);
    mockSpend.pct = 15;
    const more = shownText(await render());
    expect(more.some((t) => t.includes('more than at this point last month'))).toBe(true);
  });

  it('says nothing about spending when nothing was spent in either month', async () => {
    onDay(12);
    mockSpend.checkins = true;
    mockSpend.pct = 0;
    mockSpend.spent = 0;
    const shown = shownText(await render());
    mockSpend.spent = 1000;
    expect(shown.some((t) => t.includes('this point last month'))).toBe(false);
  });

  it.each([0, 0.4, -0.4])('does not report a 0%% spending change for %s', async (pct) => {
    onDay(12);
    mockSpend.checkins = true;
    mockSpend.pct = pct;
    expect(shownText(await render())).toContain(
      'Your spending is about the same as at this point last month.'
    );
  });

  it('says nothing about pace before the 5th, when a few days are too little to go on', async () => {
    onDay(3);
    mockSpend.checkins = true;
    mockSpend.pct = -90;
    expect(shownText(await render()).some((t) => t.includes('last month'))).toBe(false);
  });
});

let pushedLater = 0;
it.each([
  ['the EMI to pay', { action: 'loans', loanId: 'home' }, '/loans?pay=home'],
  ['the budget it names', { action: 'budgets', budgetId: 'food' }, '/budgets?budget=food'],
])('opens %s', async (_what, over, route) => {
  mockData.loadNeedsYou.mockResolvedValue({
    shown: [item('e', { tone: 'urgent', ...over }), item('b')],
    dismissed: [],
  });
  const tree = await render();
  // Past the double-tap guard an earlier test's push may have started.
  const clock = jest.spyOn(Date, 'now').mockReturnValue(Date.now() + (pushedLater += 10_000));
  act(() => rows(tree)[0].props.onPress(rows(tree)[0].props.item));
  clock.mockRestore();
  expect(require('expo-router').router.push).toHaveBeenLastCalledWith(route);
});
