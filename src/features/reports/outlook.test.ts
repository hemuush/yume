/** Where a running month is heading, with made-up figures. */
import { monthOutlook } from './outlook';

const base = {
  today: '2026-12-22',
  incomeMinor: 8_500_000,
  spentMinor: 4_860_000,
  stillDueMinor: 640_000,
  estimateMinor: 6_380_000,
};

it('splits income into spent, due, everyday and left, which add back up to it', () => {
  const o = monthOutlook(base)!;
  expect(o).toMatchObject({ daysLeft: 9, everydayRestMinor: 880_000, leftMinor: 2_120_000 });
  expect(o.monthEnd).toBe('2026-12-31');
  expect(o.spentMinor + o.stillDueMinor + o.everydayRestMinor + o.leftMinor).toBe(o.incomeMinor);
});

it('goes below zero when the month is heading past its income, and asks no days of the last one', () => {
  expect(monthOutlook({ ...base, incomeMinor: 6_000_000 })!.leftMinor).toBe(-380_000);
  expect(monthOutlook({ ...base, today: '2026-12-31' })).toMatchObject({
    daysLeft: 0,
    everydayPerDayMinor: 0,
  });
});

it('is left out without an estimate or any income', () => {
  expect(monthOutlook({ ...base, estimateMinor: null })).toBeNull();
  expect(monthOutlook({ ...base, incomeMinor: 0 })).toBeNull();
});
