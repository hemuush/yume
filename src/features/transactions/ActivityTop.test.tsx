/**
 * Top of Activity: the Spent card (the figure, its change on one line, Money in / Left) and the type
 * filter as one row of chips, picked categories under it only while any. Figures are made up.
 */
import { Text, StyleSheet, View } from 'react-native';
import { create, act, ReactTestRenderer } from 'react-test-renderer';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('@/components/CountUpAmount', () => ({ CountUpAmount: () => null }));
jest.mock('./SpendBarChart', () => ({
  ...jest.requireActual('./SpendBarChart'),
  SpendBarChart: () => null,
}));
jest.useFakeTimers();

import { TransactionsHeadline } from './TransactionsHeadline';
import { ActivityFilterChips } from './ActivityFilterChips';
import { SpendBarChart } from './SpendBarChart';

const texts = (r: ReactTestRenderer) =>
  r.root.findAllByType(Text).map((t) => [t.props.children].flat(Infinity).join(''));

function headline(over: Partial<React.ComponentProps<typeof TransactionsHeadline>> = {}) {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(
      <TransactionsHeadline
        periodKey="week-1"
        direction={0}
        expenseMinor={1_706_900}
        incomeMinor={579_600}
        expenseChangeMinor={-231_000}
        viewScope="week"
        compareLabel="last week"
        bars={[]}
        onPressDay={jest.fn()}
        selectedKey={null}
        {...over}
      />
    );
  });
  return r;
}

describe('Spent card', () => {
  it('shows the comparison under the figure and cashflow as its own line', () => {
    const all = texts(headline());
    expect(all).toEqual(expect.arrayContaining(['Spent', 'Money in', '₹5,796', 'Left', '−₹11,273']));
    expect(all.some((t) => t === '₹2,310 less')).toBe(true);
    expect(all.some((t) => t.endsWith('than last week'))).toBe(true);
  });

  it('leaves money in and net out when nothing came in, since Net would only repeat Spent', () => {
    const all = texts(headline({ incomeMinor: 0 }));
    expect(all.some((t) => t.endsWith(' in'))).toBe(false);
    expect(all.some((t) => t.startsWith('Left'))).toBe(false);
  });

  it('says how much more, in rupees, and what it is compared with', () => {
    const tree = headline({ expenseChangeMinor: 917_400, compareLabel: 'same days last week' });
    const all = texts(tree);
    expect(all.some((t) => t === '₹9,174 more')).toBe(true);
    expect(all.some((t) => t.endsWith('than same days last week'))).toBe(true);
    // An up arrow beside it: more spent.
    expect(tree.root.findAll((n) => n.props.name === 'arrow-up-right').length).toBeGreaterThan(0);
    expect(all.some((t) => t.includes('%'))).toBe(false);
  });

  it('shows no comparison when there is nothing to compare, or no change', () => {
    // The amount and its "than last week" are separate texts, so each is looked for on its own.
    for (const expenseChangeMinor of [null, 0])
      expect(texts(headline({ expenseChangeMinor })).filter((t) => /more|less|than/.test(t))).toEqual([]);
  });
});

describe('Spent card chart', () => {
  const bar = (key: string, totalMinor: number, state?: 'future' | 'outside') => ({
    key,
    label: 'T',
    totalMinor,
    isCurrent: false,
    ...(state ? { state } : {}),
  });

  it('hands the chart what a day cost so far: the days that have happened, empty ones included', () => {
    const tree = headline({
      bars: [
        bar('2026-10-01', 100_000),
        bar('2026-10-02', 0),
        bar('2026-10-03', 50_000),
        bar('2026-10-04', 0, 'future'),
      ],
    });
    expect(tree.root.findByType(SpendBarChart).props.averageMinor).toBe(50_000);
    act(() => tree.unmount());
  });

  it('draws no average with a single day, or while the figure is narrowed to a category', () => {
    const one = headline({ bars: [bar('2026-10-01', 100_000)] });
    expect(one.root.findByType(SpendBarChart).props.averageMinor).toBeNull();
    act(() => one.unmount());
    const narrowed = headline({
      narrowedTo: 'Food',
      bars: [bar('2026-10-01', 100_000), bar('2026-10-02', 0)],
    });
    expect(narrowed.root.findByType(SpendBarChart).props.averageMinor).toBeNull();
    act(() => narrowed.unmount());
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

  it('gives the picked type a raised pill', () => {
    const { theme } = require('@/constants/theme');
    const dimensions = jest
      .spyOn(require('react-native'), 'useWindowDimensions')
      .mockReturnValue({ width: 390, height: 800, fontScale: 1, scale: 3 });
    const tree = bar([]);
    const style = (label: string) => {
      const raw = tree.root.find(
        (n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function'
      ).props.style;
      return StyleSheet.flatten(typeof raw === 'function' ? raw({ pressed: false }) : raw);
    };
    expect(style('Show all')).toMatchObject({
      backgroundColor: theme.colors.pill,
    });
    expect(style('Show spent').backgroundColor).not.toBe(style('Show all').backgroundColor);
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
  'puts money in and what is left side by side, or one under the other, at $width / $fontScale',
  ({ direction, ...size }) => {
    const dimensions = jest
      .spyOn(require('react-native'), 'useWindowDimensions')
      .mockReturnValue({ ...size, height: 800, scale: 3 });
    try {
      const tree = headline();
      const cash = tree.root
        .findAllByType(View)
        .filter((n) => {
          const labels = n.findAllByType(Text).map((t) => t.props.children);
          return labels.includes('Money in') && labels.includes('Left') && !labels.includes('Spent');
        })
        .at(-1)!;
      expect(StyleSheet.flatten(cash.props.style).flexDirection).toBe(direction);
      act(() => tree.unmount());
    } finally {
      dimensions.mockRestore();
    }
  }
);
