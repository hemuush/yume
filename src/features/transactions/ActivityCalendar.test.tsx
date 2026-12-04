import { Text } from 'react-native';
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { ActivityCalendar, heatShare } from './ActivityCalendar';

jest.mock('@/lib/haptics', () => ({ haptics: { tap: jest.fn() } }));

const render = (props: Partial<React.ComponentProps<typeof ActivityCalendar>> = {}) => {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(
      <ActivityCalendar
        monthStart="2026-12-01"
        monthEnd="2026-12-31"
        daily={
          new Map([
            ['2026-12-03', 1000],
            ['2026-12-13', 7090],
          ])
        }
        today="2026-12-14"
        selected="2026-12-14"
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

describe('heatShare', () => {
  it('is zero for nothing and one for the busiest day, with quiet days still above zero', () => {
    expect(heatShare(0, 100)).toBe(0);
    expect(heatShare(100, 100)).toBe(1);
    expect(heatShare(10, 100)).toBeGreaterThan(0.1);
    expect(heatShare(5, 0)).toBe(0);
  });
});

describe('ActivityCalendar', () => {
  it('has one button per day of the month, in the right weekday column', () => {
    const r = render();
    expect(days(r)).toHaveLength(31);
    // 1 Dec 2026 is a Tuesday: a Monday blank comes first in the first row.
    const first = days(r)[0];
    expect(first.props.accessibilityLabel).toBe('Tuesday 1 December, ₹0');
    act(() => r.unmount());
  });

  it('says each past day with what was spent, and a future day without it', () => {
    const r = render();
    const label = (d: number) => days(r)[d - 1].props.accessibilityLabel;
    expect(label(13)).toBe('Sunday 13 December, ₹71');
    expect(label(20)).toBe('Sunday 20 December');
    act(() => r.unmount());
  });

  it('marks the picked day and reports a tap', () => {
    const onSelect = jest.fn();
    const r = render({ onSelect });
    expect(days(r)[13].props.accessibilityState).toEqual({ selected: true });
    expect(days(r)[12].props.accessibilityState).toEqual({ selected: false });
    act(() => days(r)[2].props.onPress());
    expect(onSelect).toHaveBeenCalledWith('2026-12-03');
    act(() => r.unmount());
  });

  it('leaves amounts out of every label when they are hidden', () => {
    const r = render({ hideAmounts: true });
    expect(days(r).every((d) => !/₹/.test(d.props.accessibilityLabel))).toBe(true);
    act(() => r.unmount());
  });

  it('draws the day numbers', () => {
    const r = render();
    const numbers = r.root.findAllByType(Text).map((t) => t.props.children);
    expect(numbers).toEqual(expect.arrayContaining([1, 14, 31]));
    act(() => r.unmount());
  });
});
