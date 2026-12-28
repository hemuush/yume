import type { Account } from '@/types';
import type { StagedTx } from '@/types/entry';
import { dateChipLabel, savedAlready } from './addEntry';

describe('dateChipLabel', () => {
  const now = new Date(2026, 10, 12);
  it('is the short day and month for a date in this year', () => {
    const label = dateChipLabel('2026-03-04', now);
    expect(label).not.toContain('2026');
    expect(label).toMatch(/4/);
  });
  it('names the year for any other year, past or future', () => {
    expect(dateChipLabel('2025-11-12', now)).toContain('2025');
    expect(dateChipLabel('2027-11-12', now)).toContain('2027');
  });
});

describe('savedAlready', () => {
  const accounts = [{ id: 'usd', name: 'Dollars', currency: 'USD' }] as Account[];
  const row = { type: 'expense', accountId: 'usd', amountMinor: 5000, label: 'Food' } as StagedTx;
  it('names the amount in the account’s currency, and which way the money went', () => {
    expect(savedAlready(row, '2026-09-26T08:22:00Z', accounts)).toMatch(
      /^You added \$50 · Food from Dollars at /
    );
    expect(savedAlready({ ...row, type: 'income' }, '2026-09-26T08:22:00Z', accounts)).toContain(
      ' to Dollars at '
    );
  });
});
