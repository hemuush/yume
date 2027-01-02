import { spendBarsStart } from './spendBarData';

it('reaches back a week, or to the 1st when that is earlier', () => {
  expect(spendBarsStart('2026-10-08')).toBe('2026-10-01');
  expect(spendBarsStart('2026-10-03')).toBe('2026-09-27');
});
