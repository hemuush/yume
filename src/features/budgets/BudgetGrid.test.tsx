/** The Budgets rows: what leads, what a row says, and when it offers to be covered. Made-up budgets. */
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';
import type { BudgetProgress } from '@/db/budgets';
import { dayMonth } from '@/lib/dateLabels';
import { budgetBoard } from './budgetForecast';
import { BudgetGrid } from './BudgetGrid';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('./useToday', () => ({ useToday: () => '2026-10-10' }));

const budget = (id: string, name: string, used: number): BudgetProgress => ({
  budget: { id, categoryId: id, periodMonth: '2026-10', limitAmountMinor: 100_000, rollover: false },
  categoryName: name,
  categoryIcon: 'utensils',
  categoryColor: '#E07A5F',
  spentMinor: used * 1000,
  effectiveLimitMinor: 100_000,
  remainingMinor: 100_000 - used * 1000,
  percentUsed: used,
  overBudget: used > 100,
});
// 10 October: 12% lasts the month, 70% runs out in 4 days, 115% is over.
const BUDGETS = [budget('c', 'Fun', 12), budget('b', 'Food', 70), budget('a', 'Rent', 115)];
const textOf = (node: { children: unknown[] }): string =>
  node.children.map((c) => (typeof c === 'string' ? c : textOf(c as { children: unknown[] }))).join('');
const trees: ReactTestRenderer[] = [];
afterEach(() => act(() => trees.splice(0).forEach((t) => t.unmount())));

function render(budgets = BUDGETS, canCover: string[] = []) {
  let tree!: ReactTestRenderer;
  const onOpen = jest.fn();
  const onCover = jest.fn();
  act(() => {
    tree = create(
      <BudgetGrid
        board={budgetBoard(budgets, '2026-10-10')}
        canCover={new Set(canCover)}
        onOpen={onOpen}
        onMore={jest.fn()}
        onCover={onCover}
      />
    );
  });
  trees.push(tree);
  const texts = tree.root.findAllByType(Text).map((t) => textOf(t));
  const labelled = (start: string) =>
    tree.root.findAll(
      (n) => typeof n.props.onPress === 'function' && n.props.accessibilityLabel?.startsWith(start)
    )[0];
  return { texts, labelled, onOpen, onCover };
}

it('leads with what is over, then what is running low, then the rest', () => {
  const { texts } = render();
  expect(texts.indexOf('Rent')).toBeLessThan(texts.indexOf('Food'));
  expect(texts.indexOf('Food')).toBeLessThan(texts.indexOf('Fun'));
  expect(texts).toEqual(
    expect.arrayContaining([
      '₹150 over',
      '₹300 left',
      `till ${dayMonth('2026-10-14')}`,
      '₹880 left',
      '₹120 of ₹1,000',
    ])
  );
});

it('offers Cover only on a budget another one can help', () => {
  const { labelled, onCover } = render(BUDGETS, ['a']);
  expect(labelled('Cover Food')).toBeUndefined();
  act(() => labelled('Cover Rent').props.onPress());
  expect(onCover).toHaveBeenCalledWith('a');
});

it('shows parent names only when two budgets share a name', () => {
  const { texts } = render([
    { ...budget('a', 'Fuel', 115), parentName: 'Car' },
    { ...budget('b', 'Fuel', 12), parentName: 'Bike' },
    { ...budget('c', 'Food', 12), parentName: 'Household' },
  ]);
  expect(texts).toEqual(expect.arrayContaining(['Fuel · Car', 'Fuel · Bike']));
  expect(texts.join()).not.toContain('Household');
});

it('opens a row by its budget id and reads it out in words', () => {
  const { labelled, onOpen } = render();
  const food = labelled('Food');
  expect(food.props.accessibilityLabel).toBe(
    `Food, ₹300 left, ₹700 of ₹1,000 spent, lasts till ${dayMonth('2026-10-14')}`
  );
  act(() => food.props.onPress());
  expect(onOpen).toHaveBeenCalledWith('b');
});
