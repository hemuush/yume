import { daysInMonthOf } from './dialDays';

it('counts the days of a month', () => {
  expect(daysInMonthOf('2026-12-14')).toBe(31);
  expect(daysInMonthOf('2026-02-10')).toBe(28);
  expect(daysInMonthOf('2024-02-29')).toBe(29);
});
