import {
  addDays,
  availablePeriods,
  daysBetween,
  inPeriod,
  latestPeriod,
  periodFileStem,
  periodLabel,
  periodRange,
  periodOfRange,
  comparisonRange,
  previousPeriod,
  weekdayIndex,
} from './period';

describe('report period', () => {
  it('spans a month, including leap February', () => {
    expect(periodRange({ kind: 'month', year: 2028, month: 2 })).toEqual({
      from: '2028-02-01',
      to: '2028-02-29',
    });
    expect(periodRange({ kind: 'month', year: 2026, month: 2 })).toEqual({
      from: '2026-02-01',
      to: '2026-02-28',
    });
  });
  it('spans a year, and all time follows the entries', () => {
    expect(periodRange({ kind: 'year', year: 2026 })).toEqual({ from: '2026-01-01', to: '2026-12-31' });
    expect(periodRange({ kind: 'all' }, ['2025-03-02', '2026-01-09', '2024-12-31'])).toEqual({
      from: '2024-12-31',
      to: '2026-01-09',
    });
    expect(periodRange({ kind: 'all' })).toBeNull();
  });
  it('tests membership on whole days, ignoring any time part', () => {
    expect(inPeriod('2026-09-30T23:59:00', { kind: 'month', year: 2026, month: 9 })).toBe(true);
    expect(inPeriod('2026-10-01', { kind: 'month', year: 2026, month: 9 })).toBe(false);
    expect(inPeriod('1999-01-01', { kind: 'all' })).toBe(true);
  });
  it('steps back over a year boundary', () => {
    expect(previousPeriod({ kind: 'month', year: 2026, month: 1 })).toEqual({
      kind: 'month',
      year: 2025,
      month: 12,
    });
    expect(previousPeriod({ kind: 'year', year: 2026 })).toEqual({ kind: 'year', year: 2025 });
    expect(previousPeriod({ kind: 'all' })).toBeNull();
  });
  it('names periods and files', () => {
    expect(periodLabel({ kind: 'month', year: 2026, month: 9 })).toBe('September 2026');
    expect(periodFileStem({ kind: 'month', year: 2026, month: 9 })).toBe('yume-2026-09');
    expect(periodFileStem({ kind: 'year', year: 2026 })).toBe('yume-2026');
    expect(periodFileStem({ kind: 'all' })).toBe('yume-all');
  });
  it('covers a financial year, 1 April to 31 March, and the days picked on Reports', () => {
    const fy = { kind: 'fy', year: 2026 } as const;
    expect(periodRange(fy)).toEqual({ from: '2026-04-01', to: '2027-03-31' });
    expect([periodLabel(fy), periodFileStem(fy)]).toEqual(['FY 2026–27', 'yume-fy-2026-27']);
    expect([inPeriod('2026-03-31', fy), inPeriod('2027-03-31', fy)]).toEqual([false, true]);
    expect(previousPeriod(fy)).toEqual({ kind: 'fy', year: 2025 });
    expect(comparisonRange(fy, '2026-12-29')).toEqual({
      from: '2025-04-01',
      to: '2025-12-29',
      partial: true,
    });
    expect(periodOfRange('2026-04-01', '2027-03-31')).toEqual(fy);
    expect(periodOfRange('2026-02-01', '2026-02-28')).toEqual({ kind: 'month', year: 2026, month: 2 });
    expect(periodOfRange('2026-01-01', '2026-12-31')).toEqual({ kind: 'year', year: 2026 });
    const trip = periodOfRange('2026-09-05', '2026-09-12');
    expect(trip).toEqual({ kind: 'range', from: '2026-09-05', to: '2026-09-12' });
    expect(periodFileStem(trip)).toBe('yume-2026-09-05-to-2026-09-12');
    expect(previousPeriod(trip)).toBeNull();
  });
  it('compares a financial year that is under way across a leap day', () => {
    expect(comparisonRange({ kind: 'fy', year: 2027 }, '2028-02-29')).toEqual({
      from: '2026-04-01',
      to: '2027-02-28',
      partial: true,
    });
    expect(comparisonRange({ kind: 'fy', year: 2026 }, '2027-03-31')).toEqual({
      from: '2025-04-01',
      to: '2026-03-31',
      partial: false,
    });
    expect(periodFileStem({ kind: 'fy', year: 2099 })).toBe('yume-fy-2099-00');
  });
  it('does day maths without time-zone drift', () => {
    expect(weekdayIndex('2026-09-30')).toBe(2); // Wednesday
    expect(weekdayIndex('2026-09-27')).toBe(6); // Sunday
    expect(daysBetween('2026-03-01', '2026-04-01')).toBe(31);
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
  it('offers only periods with entries, newest first', () => {
    const { years, months } = availablePeriods(['2025-03-02', '2026-01-09', '2026-09-30', '2026-09-01']);
    expect(years).toEqual([2026, 2025]);
    expect(months.get(2026)).toEqual([9, 1]);
    expect(latestPeriod('month', ['2026-01-09', '2026-09-01'], '2026-10-23')).toEqual({
      kind: 'month',
      year: 2026,
      month: 9,
    });
    expect(latestPeriod('year', [], '2026-10-23')).toEqual({ kind: 'year', year: 2026 });
  });
});

it('compares a running period with the same days of the one before, a finished one with all of it', () => {
  const mar = { kind: 'month', year: 2026, month: 3 } as const;
  const feb = { from: '2026-02-01', to: '2026-02-28' };
  expect(comparisonRange(mar, '2026-03-10')).toEqual({ ...feb, to: '2026-02-10', partial: true });
  // February has no 30th: capped at its last day.
  expect(comparisonRange(mar, '2026-03-30')).toEqual({ ...feb, partial: true });
  expect(comparisonRange(mar, '2026-03-31')).toEqual({ ...feb, partial: false });
  expect(comparisonRange(mar, '2026-12-25')).toEqual({ ...feb, partial: false });
  expect(comparisonRange({ kind: 'year', year: 2026 }, '2026-02-01')).toEqual({
    from: '2025-01-01',
    to: '2025-02-01',
    partial: true,
  });
  expect(comparisonRange({ kind: 'all' }, '2026-02-01')).toBeNull();
});

it('compares a running year up to the same date, whichever of the two years has a 29 February', () => {
  const upTo = (year: number, today: string) => comparisonRange({ kind: 'year', year }, today)?.to;
  // A payment on the 1st is in both sides, never in one of them only.
  expect(upTo(2025, '2025-03-01')).toBe('2024-03-01');
  expect(upTo(2028, '2028-02-29')).toBe('2027-02-28');
  expect(upTo(2028, '2028-03-31')).toBe('2027-03-31');
  // January's previous month is in the year before.
  expect(comparisonRange({ kind: 'month', year: 2027, month: 1 }, '2027-01-15')).toEqual({
    from: '2026-12-01',
    to: '2026-12-15',
    partial: true,
  });
});
