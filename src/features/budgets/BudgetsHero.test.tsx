/** The top card of Budgets: what is left to spend, how many budgets need a look, and what that leaves a day. */
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';
import { boardStatus, BudgetsHero } from './BudgetsHero';
import type { BudgetBoard } from './budgetForecast';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());

const board = (over: Partial<BudgetBoard> = {}): BudgetBoard => ({
  watch: [],
  ok: [],
  paid: [],
  leftMinor: 1_482_000,
  overMinor: 0,
  spentMinor: 1_000_000,
  limitMinor: 3_000_000,
  perDayMinor: 114_000,
  daysLeft: 13,
  overCount: 0,
  lowCount: 0,
  early: false,
  nestedCount: 0,
  trend: [],
  daysInMonth: 31,
  ...over,
});
const textOf = (node: { children: unknown[] }): string =>
  node.children.map((c) => (typeof c === 'string' ? c : textOf(c as { children: unknown[] }))).join('');
const trees: ReactTestRenderer[] = [];
afterEach(() => act(() => trees.splice(0).forEach((t) => t.unmount())));
function shown(over: Partial<BudgetBoard> = {}) {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<BudgetsHero board={board(over)} />);
  });
  trees.push(tree);
  return tree.root.findAllByType(Text).map((t) => textOf(t));
}

it('leads with what is left and what that is a day', () => {
  expect(shown()).toEqual(expect.arrayContaining(['Left to spend', '₹1,140 a day for 13 days']));
  expect(shown({ daysLeft: 1 })).toContain('₹1,140 a day for 1 day');
  expect(shown({ daysLeft: 0, perDayMinor: null })).toContain('Last day of the month');
});

it('reads out how many are over and low', () => {
  const spoken = (over: Partial<BudgetBoard>) => boardStatus(board(over)).text;
  expect(spoken({ overCount: 1, lowCount: 2 })).toBe('1 over, 2 low');
  expect(spoken({ overCount: 2 })).toBe('2 over');
  expect(spoken({ lowCount: 1 })).toBe('1 low');
  expect(spoken({ early: true })).toBe('Just started');
});

it('turns to what is over once more was spent than budgeted', () => {
  expect(shown({ overMinor: 5000, overCount: 1 })).toContain('Left to spend');
  expect(shown({ spentMinor: 3_500_000, overCount: 1 })).toEqual(
    expect.arrayContaining(['Over budget this month', '₹5,000', 'Spent', 'Budgeted', 'Still free'])
  );
});

it('explains nested limits when there are some', () => {
  expect(shown({ nestedCount: 2 }).some((t) => t.startsWith('Subcategory limits are included'))).toBe(true);
});
