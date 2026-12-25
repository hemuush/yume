import type { Account, Category, RecurringRule } from '@/types';
import { buildRecurringModel } from './recurringModel';

const account = (id: string, extra: Partial<Account> = {}) =>
  ({ id, name: id, type: 'bank', currency: 'INR', ...extra }) as Account;
const category = (id: string, extra: Partial<Category> = {}) =>
  ({ id, name: id, kind: 'expense', parentId: null, ...extra }) as Category;
const rule = (id: string, extra: Partial<RecurringRule> = {}) =>
  ({
    id,
    type: 'expense',
    accountId: 'bank',
    toAccountId: null,
    categoryId: 'rent',
    amountMinor: 100_000,
    note: id,
    frequency: 'monthly',
    intervalCount: 1,
    nextRunDate: '2026-11-20',
    endDate: null,
    active: true,
    ...extra,
  }) as RecurringRule;

const base = {
  accounts: [account('bank'), account('nest', { type: 'savings' })],
  categories: [category('rent'), category('sip', { isSensitive: true } as Partial<Category>)],
  hideAmounts: false,
};

describe('buildRecurringModel', () => {
  it('splits the rules into the running ones, biggest first, and the paused ones', () => {
    const small = rule('small', { amountMinor: 10_000 });
    const big = rule('big', { amountMinor: 900_000 });
    const off = rule('off', { active: false });
    const model = buildRecurringModel({ ...base, rules: [small, off, big] });
    expect(model.activeRules.map((r) => r.id)).toEqual(['big', 'small']);
    expect(model.pausedRules).toEqual([off]);
  });

  it('masks a rule that moves money into savings while amounts are hidden', () => {
    const toSavings = rule('save', { type: 'transfer', toAccountId: 'nest', categoryId: null });
    const shown = buildRecurringModel({ ...base, rules: [rule('rent'), toSavings] });
    expect(shown.masked.size).toBe(0);
    const hidden = buildRecurringModel({ ...base, rules: [rule('rent'), toSavings], hideAmounts: true });
    expect([...hidden.masked]).toEqual(['save']);
  });
});
