/** The Budgets grid: the two groups, what counts as "Needs a look", and the New budget row. Made-up budgets. */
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
    tree = create(<BudgetGrid budgets={budgets} onOpen={onOpen} onMore={jest.fn()} onAdd={jest.fn()} />);
  });
  return { tree, onOpen };
}

describe('BudgetGrid', () => {
  it('groups what needs a look apart from what is on track, and ends in a New budget row', () => {
    const { tree } = render();
    const shown = texts(tree);
    expect(shown).toEqual(expect.arrayContaining(['Needs a look', 'On track', 'New budget']));
    const headings = tree.root
      .findAllByType(Text)
      .filter((t) => t.props.accessibilityRole === 'header')
      .map((t) => t.props.children);
    expect(headings).toEqual(['Needs a look', 'On track']);
    // Needs a look (Rent, Food) comes before On track (Fun).
    expect(shown.indexOf('Rent')).toBeLessThan(shown.indexOf('On track'));
    expect(shown.indexOf('On track')).toBeLessThan(shown.indexOf('Fun'));
    expect(tree.root.findAll((n) => n.props.accessibilityLabel === 'New budget')).not.toHaveLength(0);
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

  it('shows parent names when subcategory names collide across groups', () => {
    const { tree } = render([
      { ...budget('a', 'Fuel', 115, true), parentName: 'Car' },
      { ...budget('b', 'Fuel', 12), parentName: 'Bike' },
      { ...budget('c', 'Food', 12), parentName: 'Household' },
    ]);
    expect(texts(tree)).toEqual(expect.arrayContaining(['Car', 'Bike']));
    expect(texts(tree)).not.toContain('Household');
    act(() => tree.unmount());
  });

  it('shows no group heading when every budget is in one group', () => {
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(
        <BudgetGrid budgets={[BUDGETS[2]]} onOpen={jest.fn()} onMore={jest.fn()} onAdd={jest.fn()} />
      );
    });
    const shown = texts(tree);
    expect(shown).toContain('Fun');
    expect(shown).not.toContain('On track');
    expect(shown).not.toContain('Needs a look');
  });

  it('opens a tile by its budget id', () => {
    const { tree, onOpen } = render();
    tree.root
      .findAll(
        (n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith('Rent')
      )[0]
      .props.onPress();
    expect(onOpen).toHaveBeenCalledWith('a');
  });
});
