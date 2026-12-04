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
  const daily = new Map([
    ['2026-11-04', 100],
    ['2026-11-20', 300],
  ]);
  it('is today when the period holds today', () => {
    expect(defaultSelectedDay('2026-12-01', '2026-12-31', '2026-12-14', daily)).toBe('2026-12-14');
  });
  it('is the latest day with spending in a past period', () => {
    expect(defaultSelectedDay('2026-11-01', '2026-11-30', '2026-12-14', daily)).toBe('2026-11-20');
  });
  it('is the last day when nothing was spent', () => {
    expect(defaultSelectedDay('2026-10-01', '2026-10-31', '2026-12-14', new Map())).toBe('2026-10-31');
  });
});
