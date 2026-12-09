/** The Budgets grid: the filter tray, what counts as "Watch", and the New budget tile. Made-up budgets. */
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';
import type { BudgetProgress } from '@/db/budgets';
import { BudgetGrid } from './BudgetGrid';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('./useToday', () => ({ useToday: () => '2026-10-10' }));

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

function render() {
  let tree!: ReactTestRenderer;
  const onOpen = jest.fn();
  act(() => {
    tree = create(<BudgetGrid budgets={BUDGETS} onOpen={onOpen} onMore={jest.fn()} onAdd={jest.fn()} />);
  });
  return { tree, onOpen };
}

const pressTab = (tree: ReactTestRenderer, label: string) =>
  act(() => {
    tree.root
      .findAll((n) => n.props.accessibilityRole === 'tab')
      .find((n) => n.findAllByType(Text).some((t) => [t.props.children].flat().join('') === label))!
      .props.onPress();
  });

describe('BudgetGrid', () => {
  it('counts what needs a look, and ends in a New budget tile under All', () => {
    const { tree } = render();
    expect(texts(tree)).toEqual(expect.arrayContaining(['All 3', 'Watch 2', 'On track 1', 'New budget']));
    expect(tree.root.findAll((n) => n.props.accessibilityLabel === 'New budget')).not.toHaveLength(0);
  });

  it('shows only the budgets that are over or ahead under Watch, and no New budget tile', () => {
    const { tree } = render();
    pressTab(tree, 'Watch 2');
    const shown = texts(tree);
    expect(shown).toEqual(expect.arrayContaining(['Rent', 'Food']));
    expect(shown).not.toContain('Fun');
    expect(shown).not.toContain('New budget');
  });

  it('shows the rest under On track', () => {
    const { tree } = render();
    pressTab(tree, 'On track 1');
    const shown = texts(tree);
    expect(shown).toContain('Fun');
    expect(shown).not.toContain('Rent');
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
