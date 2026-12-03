/**
 * Home's row of usual spends: it asks for the top expense repeats, one tap logs that spend for today with Undo, a
 * sensitive one is left out while amounts are hidden, a save elsewhere refreshes it, and with none it shows nothing.
 */
import { create, act, ReactTestRenderer } from 'react-test-renderer';

jest.setTimeout(30000);

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('expo-router', () => ({
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, [cb]),
}));
jest.mock('@/lib/haptics', () => ({ haptics: { confirm: jest.fn(), tap: jest.fn() } }));
const mockShowUndo = jest.fn();
let mockHideAmounts = false;
jest.mock('@/theme/PrivacyContext', () => ({ usePrivacy: () => ({ hideAmounts: mockHideAmounts }) }));
jest.mock('@/components/UndoToast', () => ({ useUndoToast: () => ({ show: mockShowUndo }) }));
const chai = {
  type: 'expense',
  accountId: 'acc-1',
  accountCurrency: 'INR',
  categoryId: 'cat-1',
  categoryName: 'Food & Dining',
  parentName: null,
  categoryIcon: 'coffee',
  categoryColor: '#FFB38A',
  amountMinor: 2000,
  note: 'Chai',
  timesLogged: 9,
};
jest.mock('@/db/ledger', () => ({
  getRepeatEntries: jest.fn(async () => [chai]),
  createTransaction: jest.fn(async () => ({ id: 'tx-new' })),
  deleteTransaction: jest.fn(async () => ({})),
}));
let mockChanged: (() => void) | undefined;
jest.mock('@/lib/dataEvents', () => ({
  emitTransactionsChanged: jest.fn(),
  onTransactionsChanged: (fn: () => void) => {
    mockChanged = fn;
    return () => {};
  },
}));

import { QuickLog } from './QuickLog';
import { createTransaction, deleteTransaction, getRepeatEntries } from '@/db/ledger';
import { formatMoney } from '@/lib/money';
import { toLocalIsoDate } from '@/lib/date';

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const chaiLabel = `Log Chai · ${formatMoney(2000, 'INR')} for today`;
const chips = (tree: ReactTestRenderer) =>
  tree.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && n.props.onPress);

async function render() {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<QuickLog />);
    await settle();
  });
  return tree;
}

beforeAll(async () => {
  await render();
}, 180000);

beforeEach(() => {
  jest.clearAllMocks();
  mockHideAmounts = false;
});

it('asks for the four most repeated spends, and one tap logs that spend for today with Undo', async () => {
  const tree = await render();
  expect(getRepeatEntries).toHaveBeenCalledWith(4, undefined, 'expense');
  const [chip] = chips(tree);
  expect(chip.props.accessibilityLabel).toBe(chaiLabel);

  await act(async () => {
    chip.props.onPress();
    await settle();
  });
  expect(createTransaction).toHaveBeenCalledWith({
    type: 'expense',
    accountId: 'acc-1',
    categoryId: 'cat-1',
    amountMinor: 2000,
    date: toLocalIsoDate(new Date()),
    note: 'Chai',
  });
  expect(mockShowUndo).toHaveBeenCalledWith(
    `Logged Chai · ${formatMoney(2000, 'INR')}`,
    expect.any(Function)
  );
  await act(async () => {
    await mockShowUndo.mock.calls[0][1]();
  });
  expect(deleteTransaction).toHaveBeenCalledWith('tx-new', { keep: false });
});

it('leaves a sensitive spend out while amounts are hidden, and shows nothing when none is left', async () => {
  mockHideAmounts = true;
  (getRepeatEntries as jest.Mock).mockResolvedValueOnce([{ ...chai, isSensitive: true }]);
  const tree = await render();
  expect(tree.toJSON()).toBeNull();
});

it('refreshes when an entry is saved elsewhere', async () => {
  (getRepeatEntries as jest.Mock).mockResolvedValueOnce([]);
  const tree = await render();
  expect(tree.toJSON()).toBeNull();
  await act(async () => {
    mockChanged?.();
    await settle();
  });
  expect(chips(tree).map((c) => c.props.accessibilityLabel)).toEqual([chaiLabel]);
});
