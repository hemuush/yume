import { StyleSheet, Text } from 'react-native';
import { act, create, ReactTestRenderer, type ReactTestRendererJSON } from 'react-test-renderer';
import { BillMark, DayBead } from '@/components/DayBead';
import { theme } from '@/constants/theme';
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
    const first = days(r)[0];
    expect(first.props.accessibilityLabel).toBe('Tuesday 1 December, ₹0');
    // Sunday comes first, so its row is the week the Week view shows: two blanks, then the 1st to the 5th.
    const [heads, firstWeek] = (r.toJSON() as ReactTestRendererJSON).children as ReactTestRendererJSON[];
    expect(heads.children!.map((h) => (h as ReactTestRendererJSON).children![0]).join('')).toBe('SMTWTFS');
    const names = firstWeek.children!.map((c) => (c as ReactTestRendererJSON).props.accessibilityLabel);
    expect(names.slice(0, 3)).toEqual([undefined, undefined, 'Tuesday 1 December, ₹0']);
    act(() => r.unmount());
  });

  it('says each past day with what was spent, and a future day without it', () => {
    const r = render();
    const label = (d: number) => days(r)[d - 1].props.accessibilityLabel;
    expect(label(13)).toBe('Sunday 13 December, ₹71');
    expect(label(20)).toBe('Sunday 20 December');
    expect(label(14)).toMatch(/^Monday 14 December, today/);
    act(() => r.unmount());
  });

  it('marks the picked day and reports a tap', () => {
    const onSelect = jest.fn();
    const r = render({ onSelect });
    expect(days(r)[13].props.accessibilityState).toEqual({ selected: true, disabled: false });
    expect(days(r)[12].props.accessibilityState).toEqual({ selected: false, disabled: false });
    act(() => days(r)[2].props.onPress());
    expect(onSelect).toHaveBeenCalledWith('2026-12-03');
    act(() => r.unmount());
  });

  it('keeps future dates visible but unavailable, and gives day rows a 48 dp minimum', () => {
    const onSelect = jest.fn();
    const r = render({ selected: '2026-12-20', onSelect });
    const future = days(r)[19];
    expect(future.props.accessibilityState).toEqual({ selected: false, disabled: true });
    act(() => future.props.onPress());
    expect(onSelect).not.toHaveBeenCalled();
    const style = days(r)[13].props.style;
    const idle = StyleSheet.flatten(style({ pressed: false }));
    const pressed = StyleSheet.flatten(style({ pressed: true }));
    expect(idle.minHeight).toBe(48);
    expect(pressed.minHeight).toBe(idle.minHeight);
    expect(pressed.opacity).toBeLessThan(1);
    act(() => r.unmount());
  });

  it('lets a day to come be picked when an entry is dated ahead on it, and says it is coming', () => {
    const onSelect = jest.fn();
    const daily = new Map([
      ['2026-12-03', 1000],
      ['2026-12-20', 900000],
    ]);
    const r = render({ daily, onSelect });
    const coming = days(r)[19];
    expect(coming.props.accessibilityLabel).toBe('Sunday 20 December, coming, ₹9,000');
    expect(coming.props.accessibilityState).toEqual({ selected: false, disabled: false });
    act(() => coming.props.onPress());
    expect(onSelect).toHaveBeenCalledWith('2026-12-20');
    act(() => r.unmount());
    const hidden = render({ daily, hideAmounts: true, selected: '2026-12-20' });
    expect(days(hidden)[19].props.accessibilityLabel).toBe('Sunday 20 December, coming');
    expect(days(hidden)[19].props.accessibilityState.selected).toBe(true);
    act(() => hidden.unmount());
  });

  it('leaves amounts out of every label when they are hidden', () => {
    const r = render({ hideAmounts: true });
    expect(days(r).every((d) => !/₹/.test(d.props.accessibilityLabel))).toBe(true);
    act(() => r.unmount());
  });

  it('announces a bill due without exposing hidden spending', () => {
    const r = render({ hideAmounts: true, billDays: new Set(['2026-12-13', '2026-12-20']) });
    expect(days(r)[12].props.accessibilityLabel).toBe('Sunday 13 December, bill due');
    expect(days(r)[19].props.accessibilityLabel).toBe('Sunday 20 December, bill due');
    act(() => r.unmount());
  });

  it('draws the day numbers', () => {
    const r = render();
    const numbers = r.root.findAllByType(Text).map((t) => t.props.children);
    expect(numbers).toEqual(expect.arrayContaining([1, 14, 31]));
    act(() => r.unmount());
  });
});

describe('what a day wears', () => {
  const beads = (r: ReactTestRenderer) =>
    r.root
      .findAllByType(DayBead)
      .flatMap((bead) => bead.findAll((n) => typeof n.type === 'string'))
      .map((n) => StyleSheet.flatten(n.props.style))
      .filter((f) => f.backgroundColor && f.width === f.height)
      .map((f) => ({ size: f.width as number, colour: f.backgroundColor }));

  it('draws a bigger bead under a day that cost more, none under a day that cost nothing, and today’s in coral', () => {
    const r = render();
    const [quiet, busiest, today] = beads(r);
    expect(beads(r)).toHaveLength(3);
    expect(busiest).toEqual({ size: 9, colour: theme.colors.data });
    expect(quiet.size).toBeLessThan(busiest.size);
    expect(quiet.colour).toBe(theme.colors.data);
    // Nothing spent yet: today still shows.
    expect(today).toEqual({ size: 6, colour: theme.colors.coral });
    act(() => r.unmount());
  });

  it('gives every past day the same bead while amounts are hidden', () => {
    const r = render({ hideAmounts: true });
    // The 1st to the 13th, then today (the 14th), which is no bigger with money spent than without.
    const past = beads(r).filter((bead) => bead.colour === theme.colors.data);
    expect(past).toHaveLength(13);
    expect(new Set(past.map((bead) => bead.size)).size).toBe(1);
    act(() => r.unmount());
  });

  it('marks a bill due with an open circle, beside the bead of a day that has one', () => {
    const r = render({ billDays: new Set(['2026-12-13', '2026-12-20']) });
    const open = r.root.findAllByType(BillMark);
    expect(open).toHaveLength(2);
    for (const mark of open) {
      const style = StyleSheet.flatten(mark.findAll((n) => typeof n.type === 'string')[0].props.style);
      expect(style.backgroundColor).toBeUndefined();
      expect(style.borderColor).toBe(theme.colors.link);
    }
    act(() => r.unmount());
  });
});

describe('round days on Android', () => {
  // A rounded view that only gets its first background after it was drawn shows square on Android, so every day's
  // circle owns a background from its first render (a plain day has a barely-there tint, not none).
  const circles = (r: ReactTestRenderer) =>
    r.root.findAll(
      (n) => typeof n.type === 'string' && n.props.style && StyleSheet.flatten(n.props.style)?.minWidth === 32
    );

  it('gives every day circle a background, days to come included', () => {
    const r = render();
    const list = circles(r);
    expect(list.length).toBe(31);
    for (const c of list) {
      const flat = StyleSheet.flatten(c.props.style);
      expect(flat.backgroundColor).toBeTruthy();
    }
    act(() => r.unmount());
  });

  it('keeps a background on every circle after the month changes', () => {
    const r = render();
    const before = circles(r).length;
    act(() =>
      r.update(
        <ActivityCalendar
          monthStart="2026-11-01"
          monthEnd="2026-11-30"
          daily={new Map()}
          today="2026-12-14"
          selected={null}
          hideAmounts={false}
          onSelect={jest.fn()}
        />
      )
    );
    expect(circles(r).length).toBe(30);
    expect(before).toBe(31);
    for (const c of circles(r)) expect(StyleSheet.flatten(c.props.style).backgroundColor).toBeTruthy();
    act(() => r.unmount());
  });
});
