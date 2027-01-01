import { applyScheme, getScheme } from '@/theme/scheme';
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { StyleSheet, Text, View } from 'react-native';
import { ReportHero } from './ReportHero';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/components/CountUpAmount', () => ({ CountUpAmount: () => null }));
jest.mock('@/components/Amount', () => ({ Amount: () => null }));

afterEach(() => jest.restoreAllMocks());

it.each([
  [390, 1, 'row'],
  [320, 1, 'column'],
  [390, 2, 'column'],
])('keeps summary metrics readable at width %i and text scale %s', (width, fontScale, direction) => {
  jest.spyOn(require('react-native'), 'useWindowDimensions').mockReturnValue({
    width,
    height: 800,
    fontScale,
    scale: 1,
  });
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <ReportHero
        periodName="November"
        inProgress
        spentMinor={15000}
        perDayMinor={5000}
        budget={null}
        incomeMinor={10000}
        previousIncomeMinor={0}
        comparedTo="October"
        animKey="November"
      />
    );
  });
  const metric = tree.root
    .findAllByType(View)
    .find(
      (n) =>
        n.findAllByType(Text).some((t) => t.props.children === 'Shortfall') &&
        !n.findAllByType(Text).some((t) => t.props.children === 'Income')
    )!;
  const group = tree.root
    .findAllByType(View)
    .find(
      (n) =>
        StyleSheet.flatten(n.props.style)?.flexDirection &&
        n.findAllByType(Text).some((t) => t.props.children === 'Shortfall') &&
        n.findAllByType(Text).some((t) => t.props.children === 'Income')
    )!;
  expect(StyleSheet.flatten(group.props.style).flexDirection).toBe(direction);
  const keptText = metric.findAllByType(Text).map((n) => [].concat(n.props.children).join(''));
  expect(keptText).toEqual(expect.arrayContaining(['Shortfall', '−₹50', '50% of income']));
  act(() => tree.unmount());
});

describe('the income comparison', () => {
  const texts = (inProgress: boolean) => {
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(
        <ReportHero
          periodName="November"
          inProgress={inProgress}
          spentMinor={15000}
          perDayMinor={5000}
          budget={null}
          incomeMinor={6000}
          previousIncomeMinor={10000}
          comparedTo="the month before"
          animKey="November"
        />
      );
    });
    const out = tree.root.findAllByType(Text).map((t) => [t.props.children].flat(Infinity).join(''));
    act(() => tree.unmount());
    return out;
  };

  it('gives no percentage while the period is still going, only what the one before came to', () => {
    const shown = texts(true);
    expect(shown).toContain('₹100 in the month before');
    expect(shown.some((t) => t.includes('↓') || t.includes('↑'))).toBe(false);
  });

  it('is a plain comparison once the period is over', () => {
    const shown = texts(false);
    expect(shown).toContain('↓ 40% vs the month before');
    expect(shown.some((t) => t.includes(' in the month before'))).toBe(false);
  });
});

it('gives the income comparison more room in the supporting row at 360 dp', () => {
  jest.spyOn(require('react-native'), 'useWindowDimensions').mockReturnValue({
    width: 360,
    height: 800,
    fontScale: 1,
    scale: 1,
  });
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <ReportHero
        periodName="November"
        inProgress
        spentMinor={15000}
        perDayMinor={5000}
        budget={null}
        incomeMinor={10000}
        previousIncomeMinor={9000}
        comparedTo="the month before"
        animKey="November"
      />
    );
  });
  const share = (label: string) =>
    Math.max(
      ...tree.root
        .findAllByType(View)
        .filter((n) => {
          const words = n.findAllByType(Text).map((t) => t.props.children);
          return (
            words.includes(label) && ['Income', 'Shortfall'].filter((l) => words.includes(l)).length === 1
          );
        })
        .map((n) => (StyleSheet.flatten(n.props.style)?.flex as number) ?? 0)
    );
  expect(share('Shortfall')).toBeGreaterThan(0);
  expect(share('Income')).toBeGreaterThan(share('Shortfall'));
  act(() => tree.unmount());
});

it.each([
  [320, 1],
  [390, 1.3],
  [390, 2],
])(
  'lets each stacked column take its own height at width %i and text scale %s, so no line is drawn over another',
  (width, fontScale) => {
    jest.spyOn(require('react-native'), 'useWindowDimensions').mockReturnValue({
      width,
      height: 800,
      fontScale,
      scale: 1,
    });
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(
        <ReportHero
          periodName="November"
          inProgress
          spentMinor={15000}
          perDayMinor={5000}
          budget={null}
          incomeMinor={10000}
          previousIncomeMinor={9000}
          comparedTo="the month before"
          animKey="November"
        />
      );
    });
    const columns = tree.root.findAllByType(View).filter((n) => {
      const labels = n.findAllByType(Text).map((t) => t.props.children);
      return (
        ['Spent so far', 'Income', 'Shortfall'].filter((l) => labels.includes(l)).length === 1 &&
        StyleSheet.flatten(n.props.style)?.minWidth === 0
      );
    });
    expect(columns).toHaveLength(3);
    for (const column of columns) {
      const style = StyleSheet.flatten(column.props.style);
      // A zero basis in a column has no height to share: the content draws over its neighbours.
      expect(style.flexBasis).not.toBe(0);
      expect(style.flexGrow ?? 0).toBe(0);
    }
    act(() => tree.unmount());
  }
);

it.each([
  [7500, '₹25 left'],
  [10000, 'Limit reached'],
  [12000, '₹20 over'],
] as const)('shows the budget balance for %i spent within budgets', (spentMinor, expected) => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <ReportHero
        periodName="November"
        inProgress
        spentMinor={15000}
        perDayMinor={null}
        budget={{ spentMinor, limitMinor: 10000, count: 2 }}
        incomeMinor={20000}
        previousIncomeMinor={0}
        comparedTo="October"
        animKey="November"
      />
    );
  });
  expect(tree.root.findAllByType(Text).some((node) => node.props.children === expected)).toBe(true);
  expect(
    tree.root.findAll((node) => node.props.accessibilityLabel?.includes(expected)).length
  ).toBeGreaterThan(0);
  act(() => tree.unmount());
});

it.each(['light', 'dark'] as const)(
  'balances rounded shares and shows shortfall coverage in %s mode',
  (mode) => {
    const prior = getScheme();
    let tree!: ReactTestRenderer;
    const hero = (spentMinor: number, incomeMinor: number) => (
      <ReportHero
        periodName="May"
        inProgress={false}
        spentMinor={spentMinor}
        perDayMinor={null}
        budget={null}
        incomeMinor={incomeMinor}
        previousIncomeMinor={0}
        comparedTo="April"
        animKey="May"
      />
    );
    const labels = () => tree.root.findAllByType(Text).map((n) => n.props.children);
    try {
      applyScheme(mode);
      act(() => {
        tree = create(hero(100, 800));
      });
      expect(labels()).toEqual(expect.arrayContaining(['13% of income spent', '87% of income']));
      act(() => tree.update(hero(1600, 800)));
      expect(labels()).toContain('Income covered 50% of spending');
      // A shortfall is never called fully covered.
      act(() => tree.update(hero(100_000, 99_900)));
      expect(labels()).toContain('Income covered 99% of spending');
      act(() => tree.update(hero(1600, 0)));
      expect(labels()).toContain('No income recorded');
      expect(labels().join(' ')).not.toMatch(/NaN|Infinity|Income covered/);
    } finally {
      act(() => tree?.unmount());
      applyScheme(prior);
    }
  }
);
