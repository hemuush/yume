import { dailySpendMap, defaultSelectedDay } from './dailySpend';
import type { Transaction } from '@/types';

const tx = (date: string, amountMinor: number, extra: Partial<Transaction> = {}) =>
  ({
    id: `${date}-${amountMinor}`,
    type: 'expense',
    date,
    amountMinor,
    isRefund: false,
    ...extra,
  }) as Transaction;

describe('dailySpendMap', () => {
  it('adds a day’s expenses and nets refunds off it, never below zero', () => {
    const map = dailySpendMap(
      [
        tx('2026-12-03', 1000),
        tx('2026-12-03', 500),
        tx('2026-12-04', 300),
        tx('2026-12-04', 900, { type: 'income', isRefund: true }),
        tx('2026-12-05', 700, { type: 'income' }),
      ],
      '2026-12-01',
      '2026-12-31'
    );
    expect(map.get('2026-12-03')).toBe(1500);
    expect(map.get('2026-12-04')).toBe(0);
    expect(map.has('2026-12-05')).toBe(false);
  });

  it('leaves out entries outside the period', () => {
    const map = dailySpendMap([tx('2026-11-30', 100), tx('2026-12-01', 200)], '2026-12-01', '2026-12-31');
    expect([...map.keys()]).toEqual(['2026-12-01']);
  });
});

describe('defaultSelectedDay', () => {
  const days = new Set(['2026-11-04', '2026-11-20', '2026-12-04']);
  it('is today when today has entries', () => {
    expect(defaultSelectedDay('2026-12-01', '2026-12-31', '2026-12-04', days)).toBe('2026-12-04');
  });
  it('is the latest day with entries when today is quiet', () => {
    expect(defaultSelectedDay('2026-12-01', '2026-12-31', '2026-12-05', days)).toBe('2026-12-04');
  });
  it('is the latest day with entries in a past period', () => {
    expect(defaultSelectedDay('2026-11-01', '2026-11-30', '2026-12-14', days)).toBe('2026-11-20');
  });
  it('is today for a period with nothing, when it holds today, else its last day', () => {
    expect(defaultSelectedDay('2026-12-01', '2026-12-31', '2026-12-14', new Set())).toBe('2026-12-14');
    expect(defaultSelectedDay('2026-10-01', '2026-10-31', '2026-12-14', new Set())).toBe('2026-10-31');
  });
});
