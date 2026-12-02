import { buildMonthCurve, paceGap } from './monthCurve';

describe('buildMonthCurve', () => {
  it('runs from the 1st to today in the current month, flat across days with nothing spent', () => {
    const curve = buildMonthCurve(
      [
        { date: '2026-12-01', totalMinor: 1000 },
        { date: '2026-12-03', totalMinor: 500 },
        // A day before the month (the week view used to fetch it) is ignored.
        { date: '2026-11-30', totalMinor: 9999 },
      ],
      '2026-12-01',
      '2026-12-31',
      '2026-12-04'
    );
    expect(curve.current).toBe(true);
    expect(curve.daysInMonth).toBe(31);
    expect(curve.lastDay).toBe(4);
    expect(curve.points.map((p) => p.totalMinor)).toEqual([1000, 1000, 1500, 1500]);
    expect(curve.points[2]).toEqual({ day: 3, date: '2026-12-03', dayMinor: 500, totalMinor: 1500 });
  });

  it('runs a past month to its last day', () => {
    const curve = buildMonthCurve(
      [{ date: '2026-11-30', totalMinor: 200 }],
      '2026-11-01',
      '2026-11-30',
      '2026-12-04'
    );
    expect(curve.current).toBe(false);
    expect(curve.lastDay).toBe(30);
    expect(curve.points.at(-1)?.totalMinor).toBe(200);
  });

  it('never lets a net refund day pull the running total down', () => {
    const curve = buildMonthCurve(
      [
        { date: '2026-12-01', totalMinor: 1000 },
        { date: '2026-12-02', totalMinor: -400 },
      ],
      '2026-12-01',
      '2026-12-31',
      '2026-12-02'
    );
    expect(curve.points.map((p) => p.totalMinor)).toEqual([1000, 1000]);
  });
});

describe('paceGap', () => {
  it('compares what went out with an even share of what the month has to spend', () => {
    // 31,200 spent by the 14th of 31 out of 57,600 to spend: even share 26,013.
    expect(paceGap(3_120_000, 5_760_000, 14, 31)).toBe(518_710);
    expect(paceGap(1_000_000, 5_760_000, 14, 31)).toBeLessThan(0);
  });

  it('says nothing before the 5th, or with nothing to spend', () => {
    expect(paceGap(100, 1000, 4, 31)).toBeNull();
    expect(paceGap(100, 0, 20, 31)).toBeNull();
  });
});
