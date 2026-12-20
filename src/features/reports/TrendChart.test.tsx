/** The Trends sentence: a finished month against its average, a month still going as "so far". All figures are made up. */
import { Text } from 'react-native';
import { create, act, ReactTestRenderer } from 'react-test-renderer';

// Every rendered chart owns animation frames; dispose them before Jest tears down its environment.
const mounted: ReactTestRenderer[] = [];
afterEach(() => {
  act(() => {
    for (const tree of mounted) tree.unmount();
  });
  mounted.length = 0;
});

jest.mock('@/components/ModalSheet', () => ({ ModalSheet: () => null }));
jest.mock('@/lib/money', () => ({
  ...jest.requireActual('@/lib/money'),
  formatMoney: (minor: number) => `₹${minor / 100}`,
  formatMoneyDisplay: (minor: number) => `₹${minor / 100}`.replace(/^-/, '−'),
}));

import { TrendChart } from './TrendChart';

jest.mock('@/lib/haptics', () => ({ haptics: { tap: jest.fn() } }));

const trend = ['May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct'].map((label, i) => ({
  label,
  totalMinor: [31_200, 36_500, 29_800, 38_400, 32_515, 13_784][i] * 100,
}));

const chartTouch = (r: ReactTestRenderer) =>
  r.root.findAll((n) => typeof n.props.onPress === 'function' && n.props.testID === 'trend-touch')[0];
const texts = (r: ReactTestRenderer) =>
  r.root.findAllByType(Text).map((t) => [t.props.children].flat(Infinity).join(''));

function chart(inProgress: boolean) {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(
      <TrendChart
        fixedKind="spend"
        periodName="October"
        spentMinor={13_784_00}
        trend={trend}
        baseline={33_683_00}
        inProgress={inProgress}
        netWorthTrend={[]}
      />
    );
  });
  mounted.push(r);
  return r;
}

describe('TrendChart sentence', () => {
  it('does not report a gain against an unrecorded net worth month', () => {
    let r!: ReactTestRenderer;
    act(() => {
      r = create(
        <TrendChart
          fixedKind="netWorth"
          periodName="October"
          spentMinor={0}
          trend={[]}
          baseline={null}
          netWorthTrend={[
            { label: 'Aug', month: '2026-08', netWorthMinor: 24000 },
            { label: 'Sep', month: '2026-09', netWorthMinor: 0, recorded: false },
            { label: 'Oct', month: '2026-10', netWorthMinor: 25000 },
          ]}
        />
      );
    });
    mounted.push(r);
    expect(texts(r)).toContain('Oct: ₹250 net worth');
  });
  it('reads the selected monthly amount rather than a whole-year total and disables missing slots', () => {
    let r!: ReactTestRenderer;
    act(() => {
      r = create(
        <TrendChart
          fixedKind="spend"
          periodName="2026"
          spentMinor={99999999}
          trend={[
            { label: 'Aug', month: '2026-08', totalMinor: 0, recorded: false },
            { label: 'Sep', month: '2026-09', totalMinor: 10000, recorded: true },
            { label: 'Oct', month: '2026-10', totalMinor: 25000, recorded: true },
            { label: 'Nov', month: '2026-11', totalMinor: 0, recorded: false },
          ]}
          baseline={null}
          netWorthTrend={[]}
        />
      );
    });
    mounted.push(r);
    expect(texts(r).some((t) => t.startsWith('Oct: ₹250'))).toBe(true);
    // Swiping back from Oct lands on Sep and skips nothing; the unrecorded Aug is never selectable.
    const touch = chartTouch(r);
    act(() => touch.props.onAccessibilityAction({ nativeEvent: { actionName: 'decrement' } }));
    expect(chartTouch(r).props.accessibilityLabel).toContain('Sep');
    act(() => touch.props.onAccessibilityAction({ nativeEvent: { actionName: 'decrement' } }));
    expect(chartTouch(r).props.accessibilityLabel).toContain('Sep');
    expect(texts(r).join(' ')).not.toContain('999999');
  });
  it('reads a finished month against the average', () => {
    expect(texts(chart(false))).toContain('October is ₹19899 below your average of ₹33683.');
  });

  it('reads a month still going as "so far", naming the dashed line', () => {
    expect(texts(chart(true))).toContain(
      'October so far: ₹13784. The dashed line is your usual month, ₹33683.'
    );
  });
});

describe('TrendChart touch', () => {
  it('maps touches to plotted slots when future months are unavailable', () => {
    let r!: ReactTestRenderer;
    act(() => {
      r = create(
        <TrendChart
          fixedKind="spend"
          periodName="2026"
          spentMinor={60000}
          baseline={null}
          netWorthTrend={[]}
          trend={[
            { label: 'Jan', totalMinor: 10000, recorded: true, month: '2026-01' },
            { label: 'Feb', totalMinor: 20000, recorded: true, month: '2026-02' },
            { label: 'Mar', totalMinor: 30000, recorded: true, month: '2026-03' },
            { label: 'Apr', totalMinor: 0, recorded: false, month: '2026-04' },
            { label: 'May', totalMinor: 0, recorded: false, month: '2026-05' },
          ]}
        />
      );
    });
    mounted.push(r);
    const touch = chartTouch(r);
    act(() => touch.props.onLayout({ nativeEvent: { layout: { width: 300 } } }));
    act(() => touch.props.onPress({ nativeEvent: { locationX: 82 } }));
    expect(texts(r).some((text) => text.startsWith('Feb: ₹200'))).toBe(true);
    act(() => touch.props.onPress({ nativeEvent: { locationX: 286 } }));
    expect(texts(r).some((text) => text.startsWith('Feb: ₹200'))).toBe(true);
  });
  it('names the picked month and its amount for the chart', () => {
    const r = chart(true);
    const touch = chartTouch(r);
    act(() => touch.props.onLayout({ nativeEvent: { layout: { width: 300 } } }));
    act(() => touch.props.onPress({ nativeEvent: { locationX: 14 } }));
    expect(chartTouch(r).props.accessibilityLabel).toContain('May: ₹31200');
  });
  const pressable = (r: ReactTestRenderer, text: string) =>
    r.root.find(
      (n) =>
        typeof n.props.onPress === 'function' &&
        n.findAllByType(Text).some((t) => [t.props.children].flat(Infinity).join('') === text)
    );

  function touchable(monthLink?: React.ComponentProps<typeof TrendChart>['monthLink']) {
    let r!: ReactTestRenderer;
    act(() => {
      r = create(
        <TrendChart
          fixedKind="spend"
          periodName="October"
          spentMinor={13_784_00}
          trend={trend}
          baseline={33_683_00}
          inProgress={false}
          netWorthTrend={[]}
          monthLink={monthLink}
        />
      );
    });
    mounted.push(r);
    const touch = chartTouch(r);
    act(() => {
      touch.props.onLayout({ nativeEvent: { layout: { width: 300 } } });
    });
    const at = (locationX: number) =>
      act(() => {
        touch.props.onPress({ nativeEvent: { locationX } });
      });
    return { r, at };
  }

  it('reads the month you touch against your usual, and goes back to the sentence on the last point', () => {
    const { r, at } = touchable();
    at(14);
    expect(texts(r).some((t) => t.startsWith('May: ₹31200 · 7% below your usual'))).toBe(true);
    at(286);
    expect(texts(r)).toContain('October is ₹19899 below your average of ₹33683.');
  });

  it('ignores a touch before the chart has measured its width', () => {
    let r!: ReactTestRenderer;
    act(() => {
      r = create(
        <TrendChart
          fixedKind="spend"
          periodName="October"
          spentMinor={13_784_00}
          trend={trend}
          baseline={33_683_00}
          inProgress={false}
          netWorthTrend={[]}
        />
      );
    });
    act(() => {
      chartTouch(r).props.onPress({ nativeEvent: { locationX: 14 } });
    });
    mounted.push(r);
    expect(texts(r)).toContain('October is ₹19899 below your average of ₹33683.');
  });

  it('offers to open the touched month in Reports, but not when it cannot be opened', () => {
    const open = jest.fn();
    const { r, at } = touchable((i) => (i === 0 ? { name: 'May', open } : null));
    expect(texts(r).some((t) => t.startsWith('Open '))).toBe(false);
    at(14);
    act(() => {
      pressable(r, 'Open May in Reports ›').props.onPress();
    });
    expect(open).toHaveBeenCalledTimes(1);
    at(286);
    expect(texts(r).some((t) => t.startsWith('Open '))).toBe(false);
  });
});
