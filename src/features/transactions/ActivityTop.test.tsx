/**
 * Top of Activity: the Insights sheet (money kept, what changed, fixed bills, a month's weeks) and the type
 * filter as one row of chips, picked categories under it only while any. Figures are made up.
 */
import { Text, StyleSheet, View } from 'react-native';
import { create, act, ReactTestRenderer, type ReactTestInstance } from 'react-test-renderer';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('@/components/CountUpAmount', () => ({ CountUpAmount: () => null }));
jest.mock('./SpendBarChart', () => ({
  ...jest.requireActual('./SpendBarChart'),
  SpendBarChart: () => null,
}));
jest.useFakeTimers();

import { theme } from '@/constants/theme';
import { ActivityInsights } from './ActivityInsights';
import { ActivityFilterChips } from './ActivityFilterChips';
import { SpendBarChart } from './SpendBarChart';

const texts = (r: ReactTestRenderer) =>
  r.root.findAllByType(Text).map((t) => [t.props.children].flat(Infinity).join(''));

const breakdown = (rows: [string, string, number][]) =>
  rows.map(([categoryId, name, totalMinor]) => ({ categoryId, name, color: '#FFA8CE', totalMinor }));

function comparison(current: [string, string, number][], previous: [string, string, number][]) {
  const summary = (rows: [string, string, number][]) => ({
    incomeMinor: 0,
    expenseMinor: rows.reduce((sum, r) => sum + r[2], 0),
    netMinor: 0,
    savingsContributionMinor: 0,
    categoryBreakdown: breakdown(rows),
    incomeBreakdown: [],
  });
  return {
    period: 'week',
    current: summary(current),
    previous: summary(previous),
    incomeChangePct: null,
    expenseChangePct: null,
  } as unknown as React.ComponentProps<typeof ActivityInsights>['comparison'];
}

function insights(over: Partial<React.ComponentProps<typeof ActivityInsights>> = {}) {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(
      <ActivityInsights
        periodKey="week-1"
        direction={0}
        viewScope="week"
        fromDate="2026-10-04"
        toDate="2026-10-10"
        today="2026-10-10"
        expenseMinor={1_706_900}
        incomeMinor={579_600}
        comparison={null}
        compareLabel="last week"
        daily={new Map()}
        bars={[]}
        onPressDay={jest.fn()}
        selectedKey={null}
        hideAmounts={false}
        onOpenReport={jest.fn()}
        {...over}
      />
    );
  });
  return r;
}

describe('Insights sheet', () => {
  it('shows money in, spent and left, and none of what Activity already shows', () => {
    const all = texts(insights());
    expect(all).toEqual(
      expect.arrayContaining(['Money in', '₹5,796', 'Spent', '₹17,069', 'Left', '−₹11,273'])
    );
    expect(all).toContain('You spent more than came in');
    // The period's change and the daily bars are on Activity itself.
    expect(all.some((t) => /than last week/.test(t))).toBe(false);
  });

  it('says how much of the money that came in was kept', () => {
    const all = texts(insights({ expenseMinor: 100_000, incomeMinor: 400_000 }));
    expect(all).toContain('You kept 75%');
    expect(all).toContain('+₹3,000');
  });

  it('leaves the money out when nothing came in, or while amounts are hidden', () => {
    expect(texts(insights({ incomeMinor: 0 })).some((t) => t === 'Money in')).toBe(false);
    expect(texts(insights({ hideAmounts: true })).some((t) => t === 'Money in')).toBe(false);
  });

  it('names the categories that moved most against the period before, in the colour of their move', () => {
    const tree = insights({
      comparison: comparison(
        [
          ['home', 'Home', 503_700],
          ['bills', 'Recharge/Bills', 237_000],
        ],
        [
          ['home', 'Home', 383_700],
          ['bills', 'Recharge/Bills', 498_400],
          ['food', 'Food', 390_000],
        ]
      ),
    });
    const all = texts(tree);
    expect(all).toContain('What changed from last week');
    expect(all).toEqual(
      expect.arrayContaining(['Food', '₹3,900 less', 'Recharge/Bills', '₹2,614 less', 'Home'])
    );
    const more = tree.root
      .findAllByType(Text)
      .find((t) => [t.props.children].flat().join('') === '₹1,200 more')!;
    expect(StyleSheet.flatten(more.props.style).color).toBe(theme.colors.expenseText);
  });

  it('says how much went to fixed bills, and steps aside while the list is narrowed to a category', () => {
    const cmp = comparison(
      [
        ['rent', 'Rent', 300_000],
        ['food', 'Food', 100_000],
      ],
      []
    );
    expect(texts(insights({ comparison: cmp }))).toContain('75%');
    const narrowed = texts(insights({ comparison: cmp, narrowedTo: 'Food' }));
    expect(narrowed.some((t) => t === 'Went to fixed bills')).toBe(false);
    expect(narrowed.some((t) => t === 'Money in')).toBe(false);
  });

  it('shows a month its weeks, with their average, and a week none', () => {
    const bar = (key: string, totalMinor: number) => ({ key, label: 'W', totalMinor, isCurrent: false });
    const month = insights({
      viewScope: 'month',
      bars: [bar('w1', 100_000), bar('w2', 0), bar('w3', 50_000)],
    });
    expect(month.root.findByType(SpendBarChart).props.averageMinor).toBe(50_000);
    act(() => month.unmount());
    const week = insights({ bars: [] });
    expect(week.root.findAllByType(SpendBarChart)).toHaveLength(0);
    act(() => week.unmount());
  });

  it('opens the full report', () => {
    const onOpenReport = jest.fn();
    const tree = insights({ onOpenReport });
    const button = tree.root.find(
      (n) => n.props.accessibilityRole === 'button' && typeof n.props.onPress === 'function'
    );
    act(() => button.props.onPress());
    expect(onOpenReport).toHaveBeenCalled();
  });
});

describe('Activity filter bar', () => {
  function bar(
    categoryIds: string[],
    onOpenFilters?: () => void,
    filterCount = 0,
    onFilterType = jest.fn(),
    onRemoveCategory = jest.fn()
  ) {
    let r!: ReactTestRenderer;
    act(() => {
      r = create(
        <ActivityFilterChips
          onOpenFilters={onOpenFilters}
          filterCount={filterCount}
          filterType="all"
          onFilterType={onFilterType}
          categoryIds={categoryIds}
          accountIds={[]}
          categoryName={(id) => (id === 'groc' ? 'Groceries' : id)}
          accountName={(id) => id}
          onRemoveCategory={onRemoveCategory}
          onRemoveAccount={jest.fn()}
          onClearAll={jest.fn()}
        />
      );
    });
    return r;
  }

  it('is one bar of types, with no second line when nothing is picked', () => {
    const all = texts(bar([]));
    expect(all).toEqual(['All', 'Spent', 'Income', 'Transfers']);
  });

  it.each([1, 2])(
    'switches types and ignores a repeat tap on All at 320dp and text scale %s',
    (fontScale) => {
      const dimensions = jest
        .spyOn(require('react-native'), 'useWindowDimensions')
        .mockReturnValue({ width: 320, height: 800, fontScale, scale: 1 });
      const choose = jest.fn();
      const tree = bar([], undefined, 0, choose);
      try {
        for (const label of ['all', 'spent', 'income', 'transfers']) {
          const button = tree.root.find(
            (n) => n.props.accessibilityLabel === `Show ${label}` && n.props.onPress
          );
          act(() => button.props.onPress());
        }
        expect(choose.mock.calls.map(([value]) => value)).toEqual(['expense', 'income', 'transfer']);
      } finally {
        act(() => tree.unmount());
        dimensions.mockRestore();
      }
    }
  );

  it('shows an Invest chip only while Invest is the type in use, so the row always shows a choice', () => {
    let r!: ReactTestRenderer;
    act(() => {
      r = create(
        <ActivityFilterChips
          filterType="invest"
          onFilterType={jest.fn()}
          categoryIds={[]}
          accountIds={[]}
          categoryName={(id) => id}
          accountName={(id) => id}
          onRemoveCategory={jest.fn()}
          onRemoveAccount={jest.fn()}
          onClearAll={jest.fn()}
        />
      );
    });
    expect(texts(r)).toEqual(expect.arrayContaining(['All', 'Spent', 'Income', 'Transfers', 'Invest']));
    const invest = r.root.find((n) => n.props.accessibilityLabel === 'Show invest' && n.props.onPress);
    expect(invest.props.accessibilityState.selected).toBe(true);
    act(() => r.unmount());
  });

  it('opens Filters beside the type group and retains its active count', () => {
    const open = jest.fn();
    const tree = bar([], open, 2);
    const { HeaderIconButton } = require('@/components/AppHeader');
    const action = tree.root.findByType(HeaderIconButton);
    expect(action.props.label).toBe('Filters, 2 on');
    expect(action.props.count).toBe(2);
    act(() => action.props.onPress());
    expect(open).toHaveBeenCalledTimes(1);
    act(() => tree.unmount());
  });

  it('puts only the type choices in the radio group, not Filters or the removable chips', () => {
    const dimensions = jest
      .spyOn(require('react-native'), 'useWindowDimensions')
      .mockReturnValue({ width: 390, height: 800, fontScale: 1, scale: 3 });
    const tree = bar(['groc'], jest.fn(), 1);
    const group = tree.root.find(
      (n) => typeof n.type === 'string' && n.props.accessibilityRole === 'radiogroup'
    );
    const labels = group
      .findAll((n) => typeof n.props.accessibilityLabel === 'string' && n.props.onPress)
      .map((n) => n.props.accessibilityLabel);
    expect(new Set(labels)).toEqual(new Set(['Show all', 'Show spent', 'Show income', 'Show transfers']));
    act(() => tree.unmount());
    dimensions.mockRestore();
  });

  it('puts the picked type, and no other, on the sky pill', () => {
    const dimensions = jest
      .spyOn(require('react-native'), 'useWindowDimensions')
      .mockReturnValue({ width: 390, height: 800, fontScale: 1, scale: 3 });
    const tree = bar([]);
    const fill = (label: string) =>
      StyleSheet.flatten(
        tree.root.find((n) => n.props.accessibilityLabel === label && typeof n.type === 'string').props.style
      ).backgroundColor;
    expect(fill('Show all')).toBe(theme.colors.picked);
    expect(fill('Show spent')).not.toBe(theme.colors.picked);
    act(() => tree.unmount());
    dimensions.mockRestore();
  });

  it('adds a chip for a picked category, which takes the category off again when tapped', () => {
    const remove = jest.fn();
    const tree = bar(['groc'], undefined, 0, jest.fn(), remove);
    expect(texts(tree)).toContain('Groceries');
    const chip = tree.root.find(
      (n) => n.props.accessibilityLabel === 'Remove the Groceries filter' && n.props.onPress
    );
    act(() => chip.props.onPress());
    expect(remove).toHaveBeenCalledWith('groc');
    act(() => tree.unmount());
  });
});

it.each([
  { width: 390, fontScale: 1, direction: 'row' },
  { width: 320, fontScale: 1, direction: 'column' },
  { width: 390, fontScale: 1.5, direction: 'column' },
])(
  'puts money in, spent and what is left side by side, or one under the other, at $width / $fontScale',
  ({ direction, ...size }) => {
    const dimensions = jest
      .spyOn(require('react-native'), 'useWindowDimensions')
      .mockReturnValue({ ...size, height: 800, scale: 3 });
    try {
      const tree = insights();
      const cash = tree.root
        .findAllByType(View)
        .filter((n: ReactTestInstance) => {
          const labels = n.findAllByType(Text).map((t: ReactTestInstance) => t.props.children);
          return labels.includes('Money in') && labels.includes('Spent') && labels.includes('Left');
        })
        .at(-1)!;
      expect(StyleSheet.flatten(cash.props.style).flexDirection).toBe(direction);
      act(() => tree.unmount());
    } finally {
      dimensions.mockRestore();
    }
  }
);
