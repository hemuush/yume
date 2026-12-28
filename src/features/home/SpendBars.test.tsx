import { Text, StyleSheet } from 'react-native';
import { create, act, ReactTestRenderer } from 'react-test-renderer';
import { hexToRgba } from '@/lib/color';
import { theme } from '@/constants/theme';
import { haptics } from '@/lib/haptics';

const mockPack = { primary: '#9EC5FC', secondary: '#8FE8C8' };

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('@/lib/haptics', () => ({ haptics: { tap: jest.fn() } }));
jest.mock('@/theme/AccentContext', () => ({
  useAccent: () => ({ accent: mockPack.primary, secondary: mockPack.secondary }),
}));
jest.mock('@expo/vector-icons/Feather', () => () => null);

import { SpendBars } from './SpendBars';

// Jest's default font scale is 2: the tests run at the phone's normal size unless one says otherwise.
beforeEach(() => {
  jest
    .spyOn(require('react-native'), 'useWindowDimensions')
    .mockReturnValue({ width: 390, height: 800, scale: 3, fontScale: 1 });
});
afterEach(() => jest.restoreAllMocks());

const text = (r: ReactTestRenderer) =>
  r.root
    .findAllByType(Text)
    .map((n) =>
      [n.props.children]
        .flat(Infinity)
        .filter((c) => typeof c === 'string' || typeof c === 'number')
        .join('')
    )
    .join(' | ');
function render(daily: { date: string; totalMinor: number }[], today: string) {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(<SpendBars daily={daily} today={today} />);
  });
  return r;
}
// A capsule's fill is the view that grows from its bottom edge.
const fills = (r: ReactTestRenderer) =>
  r.root.findAll(
    (n) => String(n.type) === 'View' && StyleSheet.flatten(n.props.style)?.transformOrigin === 'bottom'
  );
const heights = (r: ReactTestRenderer) =>
  fills(r).map((n) => {
    const style = StyleSheet.flatten(n.props.style);
    expect(style.height).toBe(FULL);
    return style.height * style.transform[0].scaleY;
  });
// One capsule fills the track; a smaller day keeps its square-root share of it.
const FULL = 60;
const smaller = (ratio: number) => 14 + Math.sqrt(ratio) * (FULL - 14);

it('draws the capsules in the accent, without changing spending heights', () => {
  const pack = mockPack;
  const tree = render([{ date: '2026-10-17', totalMinor: 10000 }], '2026-10-17');
  // Each capsule's fill is one solid colour (no gradient): the theme colour, and the picked day in the deeper blue.
  const colours = fills(tree).map((n) => {
    const inner = n.findAll(
      (c) => String(c.type) === 'View' && StyleSheet.flatten(c.props.style)?.backgroundColor !== undefined
    )[0];
    return StyleSheet.flatten(inner.props.style).backgroundColor;
  });
  expect(colours).toHaveLength(7);
  expect(colours.filter((c) => c === hexToRgba(pack.primary, 0.6))).toHaveLength(6);
  expect(colours.filter((c) => c === theme.colors.link)).toHaveLength(1);
  const tracks = tree.root.findAll(
    (n) => String(n.type) === 'View' && StyleSheet.flatten(n.props.style)?.maxWidth === 28
  );
  expect(tracks).toHaveLength(7);
  expect(
    tracks.every((n) => StyleSheet.flatten(n.props.style).backgroundColor === hexToRgba(pack.primary, 0.2))
  ).toBe(true);
  expect(heights(tree)).toEqual([0, 0, 0, 0, 0, 0, FULL]);
});

it('does not repeat haptics or selection updates when the selected day is tapped again', () => {
  const tree = render([], '2026-10-17');
  const selected = () =>
    tree.root.findAll(
      (n) => n.props.onPress && n.props.accessibilityRole === 'button' && n.props.accessibilityState?.selected
    )[0];
  act(() => selected().props.onPress());
  expect(haptics.tap).not.toHaveBeenCalled();
  const previous = tree.root.findAll(
    (n) => n.props.onPress && n.props.accessibilityLabel?.startsWith('Friday')
  )[0];
  act(() => previous.props.onPress());
  act(() => selected().props.onPress());
  expect(haptics.tap).toHaveBeenCalledTimes(1);
});

describe('Home spending week', () => {
  it('names the days, and calls the last one Today', () => {
    const t = text(render([{ date: '2026-10-16', totalMinor: 92_700 }], '2026-10-17'));
    for (const label of ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Today']) expect(t).toContain(label);
  });

  it('keeps unselected day amounts in their accessible labels without crowding the chart', () => {
    const r = render([{ date: '2026-10-16', totalMinor: 92_700 }], '2026-10-17');
    expect(text(r)).not.toContain('₹927');
    const day = r.root.findAll(
      (n) => n.props.onPress && n.props.accessibilityLabel?.includes('16 October')
    )[0];
    expect(day.props.accessibilityLabel).toContain('₹927');
    act(() => day.props.onPress());
    expect(text(r)).toContain('Fri, 16 Oct | ₹927');
  });

  it('starts on today with its amount read in the row above', () => {
    const r = render([{ date: '2026-10-16', totalMinor: 92_700 }], '2026-10-17');
    expect(text(r)).toContain('Today | ₹0 | No spending');
    expect(
      r.root.findAll(
        (n) =>
          n.props.accessibilityRole === 'button' &&
          n.props.accessibilityState?.selected &&
          n.props.accessibilityLabel?.includes('17')
      ).length
    ).toBeGreaterThan(0);
  });

  it('reads the picked day in the row above', () => {
    const r = render([{ date: '2026-10-16', totalMinor: 92_700 }], '2026-10-17');
    const day = r.root.findAll(
      (n) => n.props.onPress && n.props.accessibilityLabel?.includes('16 October')
    )[0];
    act(() => day.props.onPress());
    expect(text(r)).toContain('Fri, 16 Oct | ₹927');
  });
});

it('fits seven interactive days inside the card without range tabs', () => {
  const r = render([{ date: '2026-10-16', totalMinor: 92700 }], '2026-10-17');
  expect(heights(r)).toHaveLength(7);
  expect(r.root.findAll((n) => n.props.accessibilityRole === 'tab')).toHaveLength(0);
  act(() => r.unmount());
});

it('shows every completed-month week including the last partial week', () => {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(
      <SpendBars
        daily={[
          { date: '2026-09-01', totalMinor: 10000 },
          { date: '2026-09-08', totalMinor: 20000 },
          { date: '2026-09-30', totalMinor: 30000 },
        ]}
        today="2026-09-30"
        periodMode="month"
      />
    );
  });
  expect(heights(r)).toHaveLength(5);
  expect(text(r)).toContain('Week 5 · 29–30 Sept | ₹300');
  const week = r.root.findAll(
    (n) => n.props.onPress && n.props.accessibilityLabel?.startsWith('Week 2 of')
  )[0];
  act(() => week.props.onPress());
  expect(text(r)).toContain('Week 2 · 8–14 Sept | ₹200');
  act(() => r.unmount());
});

it('names a week of one day by that day alone', () => {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(<SpendBars daily={[]} today="2028-02-29" periodMode="month" />);
  });
  expect(text(r)).toContain('Week 5 · 29 Feb');
  act(() => r.unmount());
});

it('draws proportional zero-baseline heights, a small day keeping its square-root share', () => {
  const r = render(
    [
      { date: '2026-10-11', totalMinor: 10000 },
      { date: '2026-10-12', totalMinor: 5000 },
    ],
    '2026-10-17'
  );
  const h = heights(r);
  expect(h.slice(0, 2)).toEqual([FULL, smaller(0.5)]);
  expect(h.slice(2)).toEqual([0, 0, 0, 0, 0]);
  act(() => r.unmount());
});

it('defaults to today with zero spend and returns to today after a transaction refresh', () => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<SpendBars daily={[{ date: '2026-10-19', totalMinor: 11300 }]} today="2026-10-20" />);
  });
  const selected = () =>
    tree.root.findAll(
      (n) =>
        n.props.accessibilityRole === 'button' &&
        n.props.accessibilityState?.selected &&
        typeof n.props.onPress === 'function'
    )[0];
  expect(selected().props.accessibilityLabel).toMatch(/20.*October.*₹0/);
  expect(text(tree)).toContain('Today | ₹0');
  const previous = tree.root.findAll(
    (n) =>
      n.props.accessibilityRole === 'button' &&
      n.props.accessibilityLabel?.includes('19') &&
      typeof n.props.onPress === 'function'
  )[0];
  act(() => previous.props.onPress());
  expect(selected().props.accessibilityLabel).toMatch(/19.*October.*₹113/);
  act(() =>
    tree.update(
      <SpendBars
        daily={[
          { date: '2026-10-19', totalMinor: 11300 },
          { date: '2026-10-20', totalMinor: 7000 },
        ]}
        today="2026-10-20"
      />
    )
  );
  expect(selected().props.accessibilityLabel).toMatch(/20.*October.*₹70/);
  expect(text(tree)).toContain('Today | ₹70');
  act(() => tree.unmount());
});

describe('against a daily goal', () => {
  const goalBars = (todaySpentMinor: number) => {
    let r!: ReactTestRenderer;
    act(() => {
      r = create(
        <SpendBars
          daily={[{ date: '2026-10-17', totalMinor: todaySpentMinor }]}
          today="2026-10-17"
          goalMinor={50000}
          todaySpentMinor={todaySpentMinor}
        />
      );
    });
    return r;
  };
  it('says what is left, how far over, or that it was a big day', () => {
    expect(text(goalBars(27000))).toContain('₹230 left');
    expect(text(goalBars(60000))).toContain('₹100 over');
    expect(text(goalBars(270000))).toContain('A big day');
  });
  it('marks the goal on the capsules and names it', () => {
    const r = goalBars(27000);
    expect(text(r)).toContain('Daily goal ₹500');
  });
  it('keeps the goal’s tick inside the capsule when no day went past it', () => {
    const ticks = goalBars(27000).root.findAll((n) => {
      const style = StyleSheet.flatten(n.props.style);
      return (
        String(n.type) === 'View' &&
        style?.position === 'absolute' &&
        style?.bottom != null &&
        !!style.borderTopWidth
      );
    });
    expect(ticks).toHaveLength(7);
    for (const tick of ticks) {
      const style = StyleSheet.flatten(tick.props.style);
      expect(style.bottom + style.borderTopWidth).toBeLessThanOrEqual(FULL);
    }
  });
  it('opens how the allowance works from today’s row, without refilling it from refunds', () => {
    const r = goalBars(27000);
    const action = r.root.find(
      (n) =>
        n.props.accessibilityLabel?.startsWith('How today’s allowance') &&
        typeof n.props.onPress === 'function'
    );
    expect(action.props.accessibilityState.expanded).toBe(false);
    // The label names the action, so the figures it covers are its value.
    expect(action.props.accessibilityValue.text).toBe('Today, ₹270, ₹230 left');
    act(() => action.props.onPress());
    expect(text(r)).toContain('Daily goal');
    expect(text(r)).toContain('Expenses today');
    expect(text(r)).toContain('Refunds and income don’t refill your daily goal. Transfers are excluded.');
  });
  it('has no goal row or key in a past month’s weeks', () => {
    let r!: ReactTestRenderer;
    act(() => {
      r = create(
        <SpendBars
          daily={[{ date: '2026-09-30', totalMinor: 30000 }]}
          today="2026-09-30"
          periodMode="month"
          goalMinor={50000}
        />
      );
    });
    expect(text(r)).not.toContain('Daily goal');
    expect(
      r.root.findAll((n) => n.props.accessibilityLabel?.startsWith('How today’s allowance'))
    ).toHaveLength(0);
  });
});

it('leaves the amounts off the capsules at a large font size, keeping the picked day’s above', () => {
  const rn = require('react-native');
  const spy = jest
    .spyOn(rn, 'useWindowDimensions')
    .mockReturnValue({ width: 390, height: 800, scale: 3, fontScale: 1.3 });
  try {
    const r = render([{ date: '2026-10-16', totalMinor: 92_700 }], '2026-10-17');
    expect(text(r)).not.toContain('₹927 |');
    expect(text(r)).toContain('Today | ₹0');
  } finally {
    spy.mockRestore();
  }
});

it('caps the day names under the capsules, so “Today” never breaks in its narrow column', () => {
  const rn = require('react-native');
  const spy = jest
    .spyOn(rn, 'useWindowDimensions')
    .mockReturnValue({ width: 360, height: 800, scale: 3, fontScale: 2 });
  try {
    const r = render([{ date: '2026-10-16', totalMinor: 92_700 }], '2026-10-17');
    const names = r.root.findAll(
      (n) => n.props.numberOfLines === 1 && n.props.children === 'Today' && n.props.maxFontSizeMultiplier
    );
    expect(names.length).toBeGreaterThan(0);
    expect(names[0].props.maxFontSizeMultiplier).toBeLessThanOrEqual(1.3);
  } finally {
    spy.mockRestore();
  }
});
