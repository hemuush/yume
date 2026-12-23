import { dayUnder, dialMarks, dialTicks, daysInMonthOf, MARKS } from './dialTicks';

describe('dialTicks', () => {
  it('has one tick per day of the month', () => {
    expect(dialTicks([], '2026-12-14')).toHaveLength(31);
    expect(dialTicks([], '2026-02-10')).toHaveLength(28);
    expect(daysInMonthOf('2024-02-29')).toBe(29);
  });

  it('marks days to come as short future stubs and today as its own state', () => {
    const ticks = dialTicks([], '2026-12-14');
    expect(ticks[13].state).toBe('today');
    expect(ticks[12].state).toBe('past');
    expect(ticks[14].state).toBe('future');
    expect(ticks[14].length).toBeLessThan(ticks[12].length);
  });

  it('sizes a day by its spending against the biggest day, ignoring other months', () => {
    const ticks = dialTicks(
      [
        { date: '2026-12-03', totalMinor: 100 },
        { date: '2026-12-04', totalMinor: 400 },
        { date: '2026-11-30', totalMinor: 9999 },
      ],
      '2026-12-14'
    );
    expect(ticks[3].length).toBeGreaterThan(ticks[2].length);
    expect(ticks[3].length).toBe(35);
    expect(ticks[0].length).toBe(9);
  });

  it('uses the minimum length for every past day when nothing was spent', () => {
    const ticks = dialTicks([], '2026-12-14');
    expect(ticks.slice(0, 13).every((t) => t.length === 9)).toBe(true);
  });
});

describe('dialMarks', () => {
  it('always has a mark for each day a month can have, and hides the ones this month lacks', () => {
    const marks = dialMarks(dialTicks([], '2026-11-30'), 192, false);
    expect(marks.height).toHaveLength(MARKS);
    expect(marks.on.slice(-2)).toEqual([1, 0]);
    expect(marks.gone).toBe(1);
  });

  it('makes today thicker in the current month only, and draws days to come as dots', () => {
    const ticks = dialTicks([], '2026-12-14');
    const now = dialMarks(ticks, 192, true);
    expect(now.width[13]).toBeGreaterThan(now.width[12]);
    expect(now.height[14]).toBe(now.width[14]);
    expect(now.ahead[14]).toBe(true);
    expect(now.gone).toBeCloseTo(13.5 / 31);
    const past = dialMarks(ticks, 192, false);
    expect(past.width[13]).toBe(past.width[12]);
  });

  it('never gives a number the UI thread cannot use', () => {
    const { ahead: _ahead, gone, ...lists } = dialMarks(dialTicks([], '2026-02-28'), 132, true);
    for (const n of [gone, ...Object.values(lists).flat()]) expect(Number.isFinite(n)).toBe(true);
  });
});

it('finds the day under a finger, from the top and clockwise', () => {
  expect(dayUnder(0, -80, 31)).toBe(1);
  expect(dayUnder(-1, -80, 31)).toBe(1);
  expect(dayUnder(80, 0, 31)).toBe(9);
  expect(dayUnder(-12, -80, 31)).toBe(31);
  for (let day = 1; day <= 30; day++) {
    const angle = ((day - 1) / 30) * 2 * Math.PI;
    expect(dayUnder(Math.sin(angle) * 80, -Math.cos(angle) * 80, 30)).toBe(day);
  }
});
