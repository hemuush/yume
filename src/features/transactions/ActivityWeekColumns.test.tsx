import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { ActivityWeekColumns, weekFacts } from './ActivityWeekColumns';
import type { SpendBar } from './spendChart';

jest.mock('@/lib/haptics', () => ({ haptics: { tap: jest.fn() } }));

const bar = (key: string, totalMinor: number, extra: Partial<SpendBar> = {}): SpendBar => ({
  key,
  label: 'S',
  totalMinor,
  isCurrent: false,
  segments: totalMinor ? [{ categoryId: 'food', name: 'Food', color: '#000', amountMinor: totalMinor }] : [],
  ...extra,
});
// Mon 8 … Sun 14 December 2026, today the Thursday.
const week = [
  bar('2026-12-08', 1000),
  bar('2026-12-09', 3000),
  bar('2026-12-10', 0),
  bar('2026-12-11', 2000, { isCurrent: true }),
  bar('2026-12-12', 0, { state: 'future' }),
  bar('2026-12-13', 0, { state: 'future' }),
  bar('2026-12-14', 0, { state: 'future' }),
];

describe('weekFacts', () => {
  it('averages over the days that have happened and finds the busiest day and category', () => {
    const f = weekFacts(week);
    expect(f.averageMinor).toBe(1500);
    expect(f.biggest).toEqual({ date: '2026-12-09', minor: 3000 });
    expect(f.topCategory).toEqual({ name: 'Food', minor: 6000 });
  });

  it('has no busiest day or category in a week of nothing', () => {
    const f = weekFacts([bar('2026-12-08', 0), bar('2026-12-09', 0, { isCurrent: true })]);
    expect(f.averageMinor).toBe(0);
    expect(f.biggest).toBeNull();
    expect(f.topCategory).toBeNull();
  });
});

describe('ActivityWeekColumns', () => {
  const render = (props: Partial<React.ComponentProps<typeof ActivityWeekColumns>> = {}) => {
    let r!: ReactTestRenderer;
    act(() => {
      r = create(
        <ActivityWeekColumns
          bars={week}
          selected="2026-12-11"
          hideAmounts={false}
          onSelect={jest.fn()}
          {...props}
        />
      );
    });
    return r;
  };
  const cols = (r: ReactTestRenderer) =>
    r.root.findAll((n) => n.props.accessibilityRole === 'button' && typeof n.props.onPress === 'function');

  it('picks a day that has happened, and cannot pick one still to come', () => {
    const onSelect = jest.fn();
    const r = render({ onSelect });
    expect(cols(r)).toHaveLength(7);
    act(() => cols(r)[1].props.onPress());
    expect(onSelect).toHaveBeenCalledWith('2026-12-09');
    expect(cols(r)[5].props.accessibilityState.disabled).toBe(true);
    act(() => r.unmount());
  });

  it('says each day with its amount, and hides the amounts and the facts when asked', () => {
    const r = render();
    expect(cols(r)[1].props.accessibilityLabel).toBe('Wed 9, ₹30');
    expect(r.root.findAll((n) => n.props.accessibilityLabel === 'Daily average, ₹15').length).toBeGreaterThan(
      0
    );
    act(() => r.unmount());
    const hidden = render({ hideAmounts: true });
    expect(cols(hidden)[1].props.accessibilityLabel).toBe('Wed 9');
    expect(
      hidden.root.findAll((n) => /Daily average/.test(String(n.props.accessibilityLabel ?? '')))
    ).toHaveLength(0);
    act(() => hidden.unmount());
  });
});
