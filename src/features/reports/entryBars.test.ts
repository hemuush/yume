import type { Transaction } from '@/types';
import { entryBars } from './entryBars';

const tx = (date: string, amountMinor: number, isRefund = false) =>
  ({
    id: date + amountMinor,
    date,
    amountMinor,
    isRefund,
    type: isRefund ? 'income' : 'expense',
  }) as Transaction;

it('draws a bar for every day of the period, less what was refunded that day', () => {
  const bars = entryBars(
    [tx('2026-10-02', 5000), tx('2026-10-02', 2000, true), tx('2026-10-31', 700)],
    { start: '2026-10-01', end: '2026-10-31' },
    false
  );
  expect(bars).toHaveLength(31);
  expect(bars[1]).toEqual({ key: '2026-10-02', totalMinor: 3000 });
  expect(bars[30].totalMinor).toBe(700);
});

it('draws a long period by month, across a new year', () => {
  const bars = entryBars([tx('2026-01-15', 900)], { start: '2025-11-10', end: '2026-02-05' }, true);
  expect(bars.map((b) => b.key)).toEqual(['2025-11', '2025-12', '2026-01', '2026-02']);
  expect(bars[2].totalMinor).toBe(900);
});
