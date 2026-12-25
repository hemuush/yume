import { RecurringRule } from '@/types';
import { sortRunning } from './recurring.helpers';

const rule = (over: Partial<RecurringRule>): RecurringRule =>
  ({
    id: 'r',
    type: 'expense',
    accountId: 'a',
    toAccountId: null,
    categoryId: 'c',
    amountMinor: 100000,
    note: '',
    paymentMode: null,
    frequency: 'monthly',
    intervalCount: 1,
    nextRunDate: '2026-11-01',
    endDate: null,
    active: true,
    ...over,
  }) as RecurringRule;

describe('sortRunning', () => {
  it('puts expenses first, then income, then transfers, biggest month first within each', () => {
    const sorted = sortRunning([
      rule({ id: 'transfer', type: 'transfer', amountMinor: 900000 }),
      rule({ id: 'small', amountMinor: 10000 }),
      rule({ id: 'income', type: 'income', amountMinor: 4800000 }),
      rule({ id: 'big', amountMinor: 500000 }),
      rule({ id: 'yearly', amountMinor: 120000, frequency: 'yearly' }),
    ]);
    expect(sorted.map((r) => r.id)).toEqual(['big', 'small', 'yearly', 'income', 'transfer']);
  });
});
