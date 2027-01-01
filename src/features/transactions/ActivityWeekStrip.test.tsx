import { Text } from '@/components/Text';
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { StyleSheet } from 'react-native';
import { theme } from '@/constants/theme';
import { capsules } from '@/test-support/capsules';
import { ActivityWeekStrip, stripDaysOf, weekAverageMinor } from './ActivityWeekStrip';
import type { SpendBar } from './spendChart';

jest.mock('@/lib/haptics', () => ({ haptics: { tap: jest.fn() } }));

const bar = (key: string, totalMinor: number, extra: Partial<SpendBar> = {}): SpendBar => ({
  key,
  label: 'S',
  totalMinor,
  isCurrent: false,
  ...extra,
});
// Seven days from Tue 8 December 2026, today the Friday.
const week = [
  bar('2026-12-08', 1000),
  bar('2026-12-09', 3000),
  bar('2026-12-10', 0),
  bar('2026-12-11', 2000, { isCurrent: true }),
  bar('2026-12-12', 0, { state: 'future' }),
  bar('2026-12-13', 0, { state: 'future' }),
  bar('2026-12-14', 0, { state: 'future' }),
];

describe('stripDaysOf', () => {
  it('marks days after today and outside days as unpickable and today as today', () => {
    const days = stripDaysOf(week);
    expect(days.map((d) => d.future)).toEqual([false, false, false, false, true, true, true]);
    expect(days.map((d) => d.today)).toEqual([false, false, false, true, false, false, false]);
    const [outside, own] = stripDaysOf([bar('2026-11-30', 0, { state: 'outside' }), bar('2026-12-01', 500)]);
    expect([outside.future, own.future]).toEqual([true, false]);
  });
});

describe('a day to come with an entry dated ahead', () => {
  it('can be picked, says so, and stays out of the bars and the average', () => {
    const onSelect = jest.fn();
    const daily = new Map([
      ['2026-12-12', 500000],
      ['2026-12-11', 2000],
    ]);
    const marked = stripDaysOf(week, daily);
    expect(marked.filter((d) => d.comingMinor).map((d) => [d.key, d.comingMinor])).toEqual([
      ['2026-12-12', 500000],
    ]);
    let r!: ReactTestRenderer;
    act(() => {
      r = create(<ActivityWeekStrip days={marked} selected={null} hideAmounts={false} onSelect={onSelect} />);
    });
    const day = r.root.find(
      (n) => String(n.props.accessibilityLabel).includes('coming') && typeof n.props.onPress === 'function'
    );
    expect(day.props.accessibilityLabel).toBe('Sat 12, coming, ₹5,000');
    expect(day.props.disabled).toBe(false);
    act(() => day.props.onPress());
    expect(onSelect).toHaveBeenCalledWith('2026-12-12');
    act(() => r.unmount());
  });
});

describe('ActivityWeekStrip', () => {
  const render = (props: Partial<React.ComponentProps<typeof ActivityWeekStrip>> = {}) => {
    let r!: ReactTestRenderer;
    act(() => {
      r = create(
        <ActivityWeekStrip
          days={stripDaysOf(week)}
          selected="2026-12-11"
          hideAmounts={false}
          onSelect={jest.fn()}
          {...props}
        />
      );
    });
    return r;
  };
  const days = (r: ReactTestRenderer) =>
    r.root.findAll((n) => n.props.accessibilityRole === 'button' && typeof n.props.onPress === 'function');

  it('picks a day that has happened, and cannot pick one still to come', () => {
    const onSelect = jest.fn();
    const r = render({ onSelect });
    expect(days(r)).toHaveLength(7);
    act(() => days(r)[1].props.onPress());
    expect(onSelect).toHaveBeenCalledWith('2026-12-09');
    expect(days(r)[5].props.accessibilityState.disabled).toBe(true);
    act(() => days(r)[5].props.onPress());
    expect(onSelect).toHaveBeenCalledTimes(1);
    act(() => r.unmount());
  });

  it('prevents a neighbouring swipe preview from selecting a day', () => {
    const onSelect = jest.fn();
    const r = render({ onSelect, inert: true });
    for (const day of days(r)) {
      expect(day.props.accessibilityState.disabled).toBe(true);
      act(() => day.props.onPress());
    }
    expect(onSelect).not.toHaveBeenCalled();
    act(() => r.unmount());
  });

  it('says each day with its amount, and leaves the amount out when hidden', () => {
    const r = render();
    expect(days(r)[1].props.accessibilityLabel).toBe('Wed 9, ₹30');
    expect(days(r).filter((d) => d.props.accessibilityLabel.includes(', today'))).toHaveLength(1);
    act(() => r.unmount());
    const hidden = render({ hideAmounts: true });
    expect(days(hidden)[1].props.accessibilityLabel).toBe('Wed 9');
    act(() => hidden.unmount());
  });

  const amounts = (r: ReactTestRenderer) =>
    r.root
      .findAllByType(Text)
      .map((t) => [t.props.children].flat().join(''))
      .filter((t) => t.startsWith('₹'));

  it('writes over each day what it cost, and nothing over an empty day or one to come', () => {
    const r = render({ selected: null });
    expect(amounts(r)).toEqual(['₹10', '₹30', '₹20']);
    act(() => r.unmount());
    const hidden = render({ hideAmounts: true });
    expect(amounts(hidden)).toEqual([]);
    act(() => hidden.unmount());
  });

  const filled = (r: ReactTestRenderer) => capsules(r.root).map((bar) => bar.filled);

  it('fills a capsule a day by what the day cost, and alike for every past day while amounts are hidden', () => {
    const r = render();
    const [tue, wed, thu, today, ...toCome] = filled(r);
    // Wednesday cost the most, Thursday nothing.
    expect(wed).toBe(72);
    expect(today).toBeGreaterThan(tue);
    expect(tue).toBeGreaterThan(thu);
    expect([thu, ...toCome]).toEqual([0, 0, 0, 0]);
    act(() => r.unmount());
    const hidden = filled(render({ hideAmounts: true }));
    expect(new Set(hidden.slice(0, 4)).size).toBe(1);
    expect(hidden[0]).toBeGreaterThan(0);
    expect(hidden.slice(4)).toEqual([0, 0, 0]);
  });

  it('draws one day in coral with a bold name: the picked one, and today while none is picked', () => {
    const marked = (selected: string | null) => {
      const r = render({ selected });
      const coral = capsules(r.root).flatMap((bar, i) => (bar.colour === theme.colors.coral ? [i] : []));
      const bold = days(r).flatMap((day, i) =>
        StyleSheet.flatten(day.findAllByType(Text).at(-1)!.props.style).fontFamily === theme.font.bodyBold
          ? [i]
          : []
      );
      act(() => r.unmount());
      return { coral, bold };
    };
    expect(marked('2026-12-09')).toEqual({ coral: [1], bold: [1] });
    expect(marked(null)).toEqual({ coral: [3], bold: [3] });
  });

  it('draws the average as a dashed line across the capsules, and none while amounts are hidden', () => {
    const line = (hideAmounts: boolean) => {
      const r = render({ hideAmounts });
      const found = r.root.findAll((n) => n.props.testID === 'week-average' && typeof n.type === 'string');
      const top = found[0] && StyleSheet.flatten(found[0].props.style).top;
      act(() => r.unmount());
      return top;
    };
    // Half of the biggest day, under the 20 dp the amounts take: a capsule is never filled less than its own round.
    expect(line(false)).toBeCloseTo(20 + 72 - (14 + 0.5 * (72 - 14)) - 0.75);
    expect(line(true)).toBeUndefined();
  });

  it('averages the days that have happened, and nothing with one day or with amounts hidden', () => {
    expect(weekAverageMinor(stripDaysOf(week), false)).toBe(1500);
    expect(weekAverageMinor(stripDaysOf(week), true)).toBe(0);
    expect(weekAverageMinor(stripDaysOf(week.slice(3)), false)).toBe(0);
  });
});
