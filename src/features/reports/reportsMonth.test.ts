import { comparisonWindowRange } from '@/lib/period';

const today = new Date(2026, 11, 22);

it('cuts the period before to the same number of days while one is running', () => {
  expect(comparisonWindowRange({ granularity: 'month', offset: 0 }, today)).toEqual({
    start: '2026-11-01',
    end: '2026-11-22',
  });
});

it('keeps a finished period whole', () => {
  expect(comparisonWindowRange({ granularity: 'month', offset: -1 }, today)).toEqual({
    start: '2026-10-01',
    end: '2026-10-31',
  });
});

it('stops at the end of a shorter month', () => {
  expect(comparisonWindowRange({ granularity: 'month', offset: 0 }, new Date(2027, 2, 30))).toEqual({
    start: '2027-02-01',
    end: '2027-02-28',
  });
});
