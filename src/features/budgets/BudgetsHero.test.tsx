/** The top card of Budgets: what is left to spend, how many budgets need a look, and what that leaves a day. */
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';
import { BudgetsHero } from './BudgetsHero';
import type { BudgetBoard } from './budgetForecast';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());

const board = (over: Partial<BudgetBoard> = {}): BudgetBoard => ({
  watch: [],
  ok: [],
  paid: [],
  leftMinor: 1_482_000,
  overMinor: 0,
  perDayMinor: 114_000,
  daysLeft: 13,
  overCount: 0,
  lowCount: 0,
  early: false,
  nestedCount: 0,
  ...over,
});
const trees: ReactTestRenderer[] = [];
afterEach(() => act(() => trees.splice(0).forEach((t) => t.unmount())));
function shown(over: Partial<BudgetBoard> = {}) {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<BudgetsHero board={board(over)} />);
  });
  trees.push(tree);
  return tree.root.findAllByType(Text).map((t) => [t.props.children].flat().join(''));
}

it('leads with what is left and what that is a day', () => {
  expect(shown()).toEqual(
    expect.arrayContaining(['Left to spend', 'On track', 'about ₹1,140 a day for 13 days'])
  );
  expect(shown({ daysLeft: 1 })).toContain('about ₹1,140 a day for 1 day');
  expect(shown({ daysLeft: 0, perDayMinor: null })).toContain('Last day of the month');
});

it('says how many are over and low in one pill', () => {
  expect(shown({ overCount: 1, lowCount: 2 })).toContain('1 over, 2 low');
  expect(shown({ overCount: 2 })).toContain('2 over');
  expect(shown({ lowCount: 1 })).toContain('1 low');
  expect(shown({ early: true })).toContain('Just started');
});

it('turns to what is over only when no budget has anything left', () => {
  expect(shown({ leftMinor: 100, overMinor: 5000, overCount: 1 })).toContain('Left to spend');
  expect(shown({ leftMinor: 0, overMinor: 5000, overCount: 1, perDayMinor: null })).toContain(
    'Over your budgets'
  );
});

it('explains nested limits when there are some', () => {
  expect(shown({ nestedCount: 2 }).some((t) => t.startsWith('Subcategory limits are included'))).toBe(true);
});
