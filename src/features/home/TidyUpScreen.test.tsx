/**
 * Tidy up screen with mocked data: lists what was found, each fix calls the right thing and offers undo,
 * "keep" choices are saved, and it says "All tidy" when empty.
 */
import { create, act, ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';

jest.setTimeout(30000);

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-router', () => ({
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, [cb]),
}));
const mockShowUndo = jest.fn();
jest.mock('@/components/UndoToast', () => ({ useUndoToast: () => ({ show: mockShowUndo }) }));

const pair = {
  key: 'expense|bank|||5000|2026-09-23',
  ids: ['t1', 't2'],
  savedAt: ['2026-09-23 08:23:27', '2026-09-24 03:38:40'],
  type: 'expense',
  amountMinor: 5000,
  date: '2026-09-23',
  accountName: 'Bank',
  currency: 'INR',
  toAccountName: null,
  categoryName: 'Food',
  categoryIcon: 'food',
  categoryColor: '#FF9E7D',
};
const oldBalance = {
  key: 'bank|prev',
  accountId: 'bank',
  accountName: 'Bank',
  currency: 'INR',
  categoryName: 'Previous',
  ids: ['i1', 'i2'],
  totalMinor: 1_200_000,
  firstDate: '2026-08-01',
  lastDate: '2026-09-01',
};
const mockReport = { current: { repeats: [pair], startingBalances: [oldBalance] } };
jest.mock('@/db/tidyUp', () => ({
  getTidyUpReport: async () => mockReport.current,
  keepRepeatGroup: jest.fn(async () => {}),
  keepAsIncome: jest.fn(async () => {}),
  deleteNewestOfGroup: jest.fn(async () => ({ table: 'transactions', row: {} })),
  undoDeleteNewestOfGroup: jest.fn(async () => {}),
  moveToOpeningBalance: jest.fn(async () => ({
    transaction: {},
    accountId: 'bank',
    movedMinor: 0,
  })),
  undoMoveToOpeningBalance: jest.fn(async () => {}),
}));

import TidyUpScreen from '../../../app/tidy-up';
import { keepRepeatGroup, deleteNewestOfGroup, moveToOpeningBalance, keepAsIncome } from '@/db/tidyUp';

async function render() {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<TidyUpScreen />);
  });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
  return tree;
}
const texts = (tree: ReactTestRenderer) =>
  tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));
async function tap(tree: ReactTestRenderer, title: string) {
  await act(async () => {
    await tree.root
      .find((n) => n.props.title === title && typeof n.props.onPress === 'function')
      .props.onPress();
  });
}

beforeAll(async () => {
  await render();
}, 180000);

describe('Tidy up screen', () => {
  it('lists repeats and old balances', async () => {
    const shown = texts(await render());
    expect(shown).toEqual(expect.arrayContaining(['Same entry twice?', 'Old balances logged as income']));
    expect(shown.some((t) => t.startsWith('₹50 · Food · Bank'))).toBe(true);
    expect(shown.some((t) => t.startsWith('₹12,000 · Previous · Bank'))).toBe(true);
  });

  it('shows a foreign account’s amounts in its own currency, and names the year of an old date', async () => {
    const saved = mockReport.current;
    mockReport.current = {
      repeats: [{ ...pair, currency: 'USD', date: '2025-03-04' }],
      startingBalances: [
        { ...oldBalance, currency: 'USD', ids: ['i1'], firstDate: '2025-08-01', lastDate: '2025-08-01' },
      ],
    };
    const shown = texts(await render());
    mockReport.current = saved;
    expect(shown.some((t) => t.startsWith('$50 · Food · Bank'))).toBe(true);
    expect(shown.some((t) => t.startsWith('$12,000 · Previous · Bank'))).toBe(true);
    expect(shown.some((t) => /^4 Mar 2025 · saved /.test(t))).toBe(true);
    expect(shown.some((t) => t.startsWith('1 Aug 2025. If this is money'))).toBe(true);
    expect(shown.some((t) => t.includes('₹'))).toBe(false);
  });

  it('keeps the months of a group of old balances together, so a wrapped line never splits "Aug 2026 – Sep 2026"', async () => {
    const shown = texts(await render());
    const line = shown.find((t) => t.startsWith('2 entries, '));
    expect(line).toBeDefined();
    // "2 entries," breaks where it likes; the range after it is one piece.
    const range = line!.split('2 entries, ')[1].split('. If')[0];
    expect(range).toMatch(/\u00A0–\u00A0/);
    expect(range.replace(/\u00A0/g, '').includes(' ')).toBe(false);
  });

  it('lists three saved times as "a, b and c"', async () => {
    const saved = mockReport.current;
    const savedAt = ['2026-09-23 08:23:27', '2026-09-24 03:38:40', '2026-09-25 03:38:40'];
    mockReport.current = { repeats: [{ ...pair, ids: ['t1', 't2', 't3'], savedAt }], startingBalances: [] };
    const shown = texts(await render());
    mockReport.current = saved;
    const line = shown.find((t) => t.includes('3 times, saved'));
    expect(line).toMatch(/saved [^,]+, [^,]+ and [^,]+$/);
  });

  it('deletes one of a pair with an undo, or keeps both', async () => {
    const tree = await render();
    await tap(tree, 'Delete one');
    expect(deleteNewestOfGroup).toHaveBeenCalledWith(pair);
    expect(mockShowUndo).toHaveBeenCalledWith('Repeat moved to Recently deleted', expect.any(Function));
    await tap(tree, 'Keep both');
    expect(keepRepeatGroup).toHaveBeenCalledWith(pair.key);
  });

  it('moves a group of old balances to the opening balance with an undo, or keeps them as income', async () => {
    const tree = await render();
    await tap(tree, 'Move to opening balance');
    expect(moveToOpeningBalance).toHaveBeenCalledWith(oldBalance);
    expect(mockShowUndo).toHaveBeenCalledWith('Moved to Bank’s opening balance', expect.any(Function));
    await tap(tree, 'They’re real income');
    expect(keepAsIncome).toHaveBeenCalledWith('bank|prev');
  });

  it('says how many things there are to look at, in one line', async () => {
    const shown = texts(await render());
    // One line says how much there is; the sections below say what, so the checks are not listed again.
    expect(shown).toContain('2 things to look at.');
    expect(shown).toContain(' Every fix can be undone.');
    expect(shown).not.toContain('Same entry twice');
  });

  it('says all tidy when there is nothing, with every check ticked', async () => {
    const saved = mockReport.current;
    mockReport.current = { repeats: [], startingBalances: [] };
    const shown = texts(await render());
    expect(shown).toContain('All tidy');
    expect(shown.filter((t) => t === 'None')).toHaveLength(2);
    expect(shown).not.toContain(' Every fix can be undone.');
    mockReport.current = saved;
  });
});
