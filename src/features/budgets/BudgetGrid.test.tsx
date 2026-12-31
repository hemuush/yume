/** The Budgets list: its order, what counts as ahead of pace, and no add row under it. Made-up budgets. */
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';
import type { BudgetProgress } from '@/db/budgets';
import { formatMoney } from '@/lib/money';
import { BudgetGrid } from './BudgetGrid';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/hooks/useToday', () => ({ useToday: () => '2026-10-10' }));

const budget = (id: string, name: string, used: number, over = false): BudgetProgress =>
  ({
    budget: { id, categoryId: id, periodMonth: '2026-10' },
    categoryName: name,
    categoryIcon: 'utensils',
    categoryColor: '#E07A5F',
    spentMinor: used * 1000,
    effectiveLimitMinor: 100_000,
    remainingMinor: 100_000 - used * 1000,
    percentUsed: used,
    overBudget: over,
  }) as BudgetProgress;

// 10 October is a third through the month, so 12% is on pace, 70% is ahead, 115% is over.
const BUDGETS = [budget('a', 'Rent', 115, true), budget('b', 'Food', 70), budget('c', 'Fun', 12)];

const texts = (tree: ReactTestRenderer) =>
  tree.root.findAllByType(Text).map((t) => [t.props.children].flat().join(''));

function render(budgets = BUDGETS) {
  let tree!: ReactTestRenderer;
  const onOpen = jest.fn();
  act(() => {
    tree = create(<BudgetGrid budgets={budgets} onOpen={onOpen} onMore={jest.fn()} />);
  });
  return { tree, onOpen };
}

describe('BudgetGrid', () => {
  it('lists over first, then ahead of pace, then the rest, with today named above them', () => {
    const { tree } = render([BUDGETS[2], BUDGETS[1], BUDGETS[0]]);
    const shown = texts(tree);
    expect(shown).toContain('today · 10');
    expect(shown.indexOf('Rent')).toBeLessThan(shown.indexOf('Food'));
    expect(shown.indexOf('Food')).toBeLessThan(shown.indexOf('Fun'));
    expect(shown).toEqual(expect.arrayContaining(['over', 'left · fast', 'left']));
    expect(shown).not.toContain('New budget');
    act(() => tree.unmount());
  });

  it('puts the largest overage first and keeps spending visible for ahead-of-pace budgets', () => {
    const { tree } = render([BUDGETS[1], BUDGETS[0], budget('d', 'Travel', 135, true)]);
    const shown = texts(tree);
    expect(shown).toContain('Travel');
    expect(shown.indexOf('Travel')).toBeLessThan(shown.indexOf('Rent'));
    expect(shown.indexOf('Rent')).toBeLessThan(shown.indexOf('Food'));
    expect(shown).toContain(`${formatMoney(70000)} of ${formatMoney(100000)}`);
    act(() => tree.unmount());
  });

  it('shows parent names when subcategory names collide', () => {
    const { tree } = render([
      { ...budget('a', 'Fuel', 115, true), parentName: 'Car' },
      { ...budget('b', 'Fuel', 12), parentName: 'Bike' },
      { ...budget('c', 'Food', 12), parentName: 'Household' },
    ]);
    expect(texts(tree)).toEqual(expect.arrayContaining(['Car', 'Bike']));
    expect(texts(tree)).not.toContain('Household');
    act(() => tree.unmount());
  });

  it('opens a row by its budget id', () => {
    const { tree, onOpen } = render();
    tree.root
      .findAll(
        (n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith('Rent')
      )[0]
      .props.onPress();
    expect(onOpen).toHaveBeenCalledWith('a');
  });
});
