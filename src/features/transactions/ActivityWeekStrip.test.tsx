import { Text } from '@/components/Text';
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { ActivityWeekStrip, stripDaysOf } from './ActivityWeekStrip';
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

  it('puts the amount on the biggest day when today has nothing, or the week has no today', () => {
    const amounts = (r: ReactTestRenderer) =>
      r.root.findAllByType(Text).filter((t) => [t.props.children].flat().join('').startsWith('₹'));
    const shown = (days: ReturnType<typeof stripDaysOf>) => {
      const r = render({ days, selected: null });
      const texts = amounts(r).map((t) => [t.props.children].flat().join(''));
      act(() => r.unmount());
      return texts[0];
    };
    const quietToday = stripDaysOf(week.map((b) => (b.isCurrent ? { ...b, totalMinor: 0 } : b)));
    expect(shown(quietToday)).toBe('₹30');
    expect(shown(stripDaysOf(week.map((b) => ({ ...b, isCurrent: false }))))).toBe('₹30');
    expect(shown(stripDaysOf(week))).toBe('₹20');
  });
});
