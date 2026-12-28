import {
  dayLabel,
  dayMonth,
  dayMonthYear,
  dayMonthMaybeYear,
  weekdayDayMonth,
  weekdayDayMonthYear,
  weekdayDayMonthMaybeYear,
} from './dateLabels';

describe('dayLabel', () => {
  const today = new Date(2026, 0, 1, 9);
  it('says Today and Yesterday, also over New Year', () => {
    expect(dayLabel('2026-01-01', today)).toBe('Today');
    expect(dayLabel('2025-12-31', today)).toBe('Yesterday');
  });
  it('gives the short date for any other day, with the year once it is not this one', () => {
    expect(dayLabel('2026-01-04', today)).toBe(dayMonth('2026-01-04'));
    expect(dayLabel('2025-03-03', today)).toBe(dayMonthYear('2025-03-03'));
  });
});

describe('weekdayDayMonthMaybeYear', () => {
  const today = new Date(2026, 10, 12);
  it('leaves the year off a date in this year', () => {
    expect(weekdayDayMonthMaybeYear('2026-03-03', today)).toBe(weekdayDayMonth('2026-03-03'));
  });
  it('names the year of a date in any other, past or future', () => {
    expect(weekdayDayMonthMaybeYear('2027-03-03', today)).toBe(weekdayDayMonthYear('2027-03-03'));
    expect(weekdayDayMonthMaybeYear('2027-03-03', today)).toContain('2027');
    expect(weekdayDayMonthMaybeYear('2025-12-31', today)).toContain('2025');
  });
});

describe('dayMonthMaybeYear', () => {
  const today = new Date(2026, 10, 12);
  it('leaves a date in this year as day and month', () => {
    expect(dayMonthMaybeYear('2026-03-03', today)).toBe(dayMonth('2026-03-03'));
  });
  it('names the year for a date from another year, either side', () => {
    expect(dayMonthMaybeYear('2025-10-05', today)).toBe(dayMonthYear('2025-10-05'));
    expect(dayMonthMaybeYear('2027-01-02', today)).toBe(dayMonthYear('2027-01-02'));
    expect(dayMonthMaybeYear('2025-10-05', today)).toContain('2025');
  });
});
