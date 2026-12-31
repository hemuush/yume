import { dayAtPoint, dialTicks, daysInMonthOf } from './dialTicks';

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
    expect(ticks[3].length).toBe(22);
    expect(ticks[0].length).toBe(6);
  });

  it('uses the minimum length for every past day when nothing was spent', () => {
    const ticks = dialTicks([], '2026-12-14');
    expect(ticks.slice(0, 13).every((t) => t.length === 6)).toBe(true);
  });
});

describe('dayAtPoint', () => {
  // A 200-wide ring in a 31-day month, read on the 27th.
  const at = (day: number, radius = 80) => {
    const angle = -Math.PI / 2 + ((day - 1) / 31) * 2 * Math.PI;
    return dayAtPoint(Math.cos(angle) * radius, Math.sin(angle) * radius, 200, 31, 27);
  };

  it('reads each elapsed day where its tick sits, the 1st at the top', () => {
    expect(dayAtPoint(0, -80, 200, 31, 27)).toBe(1);
    for (let day = 1; day <= 27; day++) expect(at(day)).toBe(day);
  });

  it('keeps reading when the finger drifts outside the ring', () => {
    expect(at(9, 140)).toBe(9);
  });

  it('ignores days to come and the middle, where the balance sits', () => {
    expect(at(29)).toBeNull();
    expect(at(9, 40)).toBeNull();
  });
});
