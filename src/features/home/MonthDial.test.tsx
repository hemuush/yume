/** The month ring: a bead per day sized by its spending, today's, the bills' and the day numbers around it. */
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { Circle, Text as SvgText } from 'react-native-svg';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
// With reduced motion the ring is whole at once: here it is measured, not watched drawing itself in.
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => true }));

import { theme } from '@/constants/theme';
import { homeInk } from '@/theme/ink';
import { MonthDial } from './MonthDial';

function render(over: Partial<React.ComponentProps<typeof MonthDial>> = {}) {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <MonthDial
        daily={[]}
        today="2026-12-26"
        currentMonth
        progressLabel="Day 26 of 31"
        balance={<></>}
        {...over}
      />
    );
  });
  return tree;
}
const numbers = (t: ReactTestRenderer) => t.root.findAllByType(SvgText).map((n) => n.props.children);
/** The days' own beads, in order; the ring itself and the bills' open ones have no fill. */
const beads = (t: ReactTestRenderer) =>
  t.root.findAllByType(Circle).filter((n) => n.props.fill && n.props.fill !== 'none');
const radius = (bead: ReturnType<typeof beads>[number]) => bead.props.animatedProps.r as number;
const filled = (t: ReactTestRenderer, fill: string) => beads(t).filter((n) => n.props.fill === fill);
const openBeads = (t: ReactTestRenderer) =>
  t.root
    .findAllByType(Circle)
    .filter((n) => n.props.fill === 'none' && [homeInk.bill, homeInk.tick].includes(n.props.stroke));
/** The parts of the ring's sky: how much of the whole round each covers, and its colour. */
const sky = (t: ReactTestRenderer) =>
  t.root
    .findAllByType(Circle)
    .filter((n) => n.props.strokeDasharray && n.props.animatedProps.strokeOpacity > 0)
    .map((n) => ({
      share: n.props.strokeDasharray[0] / (2 * Math.PI * n.props.r),
      colour: n.props.stroke as string,
    }));

it('names the 1st, 8th, 16th and 24th, except the one that is today', () => {
  expect(numbers(render())).toEqual([1, 8, 16, 24]);
  expect(numbers(render({ today: '2026-12-08' }))).toEqual([1, 16, 24]);
});

it('drops the numbers where the ring is too small to read them', () => {
  expect(numbers(render({ balance: undefined }))).toEqual([]);
});

it('draws a bead for every day, bigger the more that day spent', () => {
  const tree = render({
    daily: [
      { date: '2026-12-03', totalMinor: 40_000 },
      { date: '2026-12-04', totalMinor: 10_000 },
    ],
  });
  const all = beads(tree);
  expect(all).toHaveLength(31);
  const [second, third, fourth] = [all[1], all[2], all[3]].map(radius);
  expect(third).toBeGreaterThan(fourth);
  expect(fourth).toBeGreaterThan(second);
  // Days to come are the faint ones.
  expect(filled(tree, homeInk.rest)).toHaveLength(5);
});

it('marks today with the one coral bead, and a past month with none', () => {
  const today = filled(render(), theme.colors.coral);
  expect(today).toHaveLength(1);
  // Nothing spent yet, it still stands out from a day gone by with nothing spent.
  expect(radius(today[0])).toBeGreaterThan(radius(beads(render())[0]));
  const past = render({ currentMonth: false, today: '2026-11-30' });
  expect(filled(past, theme.colors.coral)).toHaveLength(0);
  expect(filled(past, homeInk.tick)).toHaveLength(30);
});

it('fills the ring with the logo’s sky up to today, and all the way round for a month gone by', () => {
  const covered = (t: ReactTestRenderer) => sky(t).reduce((sum, part) => sum + part.share, 0);
  // Its first half comes up from a paler sky, so it is drawn in two parts.
  expect(covered(render())).toBeCloseTo(25 / 31);
  expect(sky(render())).toHaveLength(2);
  const past = render({ currentMonth: false, today: '2026-11-30' });
  expect(sky(past)).toEqual([{ share: 1, colour: theme.colors.picked }]);
  // On the 1st there is only the dot under today's bead.
  expect(covered(render({ today: '2026-12-01' }))).toBeLessThan(0.001);
});

it('draws a bill due as an open bead, around today’s own when it falls today', () => {
  const tree = render({ billDays: [26, 28] });
  const [today] = filled(tree, theme.colors.coral);
  const bills = openBeads(tree);
  expect(bills).toHaveLength(2);
  // On the sky it is drawn as that part's beads are; on the empty part of the ring, in the bills' own blue.
  expect(bills.map((bill) => bill.props.stroke)).toEqual([homeInk.tick, homeInk.bill]);
  expect([bills[0].props.cx, bills[0].props.cy]).toEqual([today.props.cx, today.props.cy]);
  expect(bills[0].props.r).toBeGreaterThan(radius(today) + 2);
  // The 28th, still to come, is its open bead alone.
  expect(beads(tree)).toHaveLength(30);
});

it('draws the picked day dark and bigger, the days beside it a little bigger too', () => {
  const plain = beads(render()).map(radius);
  const tree = render({ selectedDay: 10, onSelectDay: jest.fn() });
  const picked = beads(tree);
  expect(filled(tree, theme.colors.onPicked)).toEqual([picked[9]]);
  const grown = picked.map((bead, i) => radius(bead) - plain[i]);
  expect(grown[9]).toBeGreaterThan(grown[8]);
  expect(grown[8]).toBeGreaterThan(0);
  expect(grown[8]).toBe(grown[10]);
  expect(grown[20]).toBe(0);
});
