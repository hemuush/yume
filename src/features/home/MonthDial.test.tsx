/** The money ring: the month's shares around it, the thin line of the days gone inside it, today's and the picked day's dots. */
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { Circle } from 'react-native-svg';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
// With reduced motion the ring is whole at once: here it is measured, not watched drawing itself in.
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => true }));

import { theme } from '@/constants/theme';
import { homeInk } from '@/theme/ink';
import { MonthDial } from './MonthDial';

const SHARES = { spent: 0.25, saved: 0.25, due: 0.2, free: 0.3 };

function render(over: Partial<React.ComponentProps<typeof MonthDial>> = {}) {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <MonthDial
        today="2026-12-26"
        shares={SHARES}
        currentMonth
        progressLabel="Day 26 of 31"
        balance={<></>}
        {...over}
      />
    );
  });
  return tree;
}
const RING = 128;
const INNER = 104;
/** The drawn stretches of a circle of radius `r`: how much of the whole round each covers, its colour, width and opacity. */
const stretches = (t: ReactTestRenderer, r: number) =>
  t.root
    .findAllByType(Circle)
    .filter((n) => n.props.r === r && n.props.strokeDasharray && n.props.animatedProps.strokeOpacity > 0)
    .map((n) => ({
      share: n.props.strokeDasharray[0] / (2 * Math.PI * r),
      colour: n.props.stroke as string,
      width: n.props.strokeWidth as number,
      opacity: n.props.animatedProps.strokeOpacity as number,
    }));
const dots = (t: ReactTestRenderer, fill: string) =>
  t.root.findAllByType(Circle).filter((n) => n.props.fill === fill && n.props.r < 10);

it('goes round with what was spent, saved, still owed in bills and still free, in that order', () => {
  const parts = stretches(render(), RING);
  expect(parts.map((p) => p.colour)).toEqual([
    homeInk.shareSpent,
    homeInk.shareSaved,
    homeInk.shareDue,
    homeInk.shareFree,
  ]);
  // Each gives up a little of its length to the space between it and the next.
  parts.forEach((p, i) => expect(p.share).toBeCloseTo(Object.values(SHARES)[i], 1));
  expect(parts.every((p, i) => p.share < Object.values(SHARES)[i])).toBe(true);
});

it('leaves out a share with nothing in it, and closes the ring with one share alone', () => {
  expect(stretches(render({ shares: { spent: 0.4, saved: 0, due: 0, free: 0.6 } }), RING)).toHaveLength(2);
  const all = stretches(render({ shares: { spent: 1, saved: 0, due: 0, free: 0 } }), RING);
  expect(all).toEqual([expect.objectContaining({ share: 1, colour: homeInk.shareSpent })]);
});

it('draws only the empty track with no income', () => {
  expect(stretches(render({ shares: null }), RING)).toEqual([]);
});

it('widens the picked share and dims the others, but not what is free', () => {
  const parts = stretches(render({ focus: 'due' }), RING);
  const [spent, saved, due, free] = parts;
  expect(due.width).toBeGreaterThan(spent.width);
  expect(due.opacity).toBe(1);
  expect(spent.opacity).toBeLessThan(1);
  expect(saved.opacity).toBeLessThan(1);
  expect(free.opacity).toBe(1);
});

it('runs the inner line from the 1st to today, and all the way round for a month gone by', () => {
  const [line] = stretches(render(), INNER);
  expect(line.share).toBeCloseTo(25 / 31);
  const [past] = stretches(render({ currentMonth: false, today: '2026-11-30' }), INNER);
  expect(past.share).toBe(1);
  // On the 1st there is only today's dot.
  expect(stretches(render({ today: '2026-12-01' }), INNER)[0].share).toBeLessThan(0.001);
});

it('marks today with the one coral dot on the inner line, and a past month with none', () => {
  const [today] = dots(render(), theme.colors.coral);
  const angle = -Math.PI / 2 + (25 / 31) * 2 * Math.PI;
  expect(today.props.cx).toBeCloseTo(165 + Math.cos(angle) * INNER);
  expect(today.props.cy).toBeCloseTo(165 + Math.sin(angle) * INNER);
  expect(dots(render({ currentMonth: false, today: '2026-11-30' }), theme.colors.coral)).toHaveLength(0);
});

it('puts a dark dot on the picked day', () => {
  expect(dots(render(), theme.colors.onPicked)).toHaveLength(0);
  const [picked] = dots(render({ selectedDay: 1, onSelectDay: jest.fn() }), theme.colors.onPicked);
  expect(picked.props.cx).toBeCloseTo(165);
  expect(picked.props.cy).toBeCloseTo(165 - INNER);
});

it('reads out the bills still to come', () => {
  const tree = render({ billDays: [4, 27, 30] });
  const [svg] = tree.root.findAll((n) => n.props.accessibilityRole === 'image');
  expect(svg.props.accessibilityLabel).toContain('Bills due on 27, 30.');
});
