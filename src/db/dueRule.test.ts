/** A bill paid early by hand is matched to its schedule, which moves on only when the person says it is that bill. */
import { createRealDataTestDb } from '@/test-support/realDataTestDb';
import { REAL_TIMERS } from '@/test-support/realTimers';

const mockTestDb = createRealDataTestDb();
jest.mock('@/db/client', () => ({ getDb: async () => mockTestDb }));
jest.mock('@/lib/notifications', () => ({ rebuildNotifications: async () => true }));

import { CREATE_TABLES_SQL } from '@/db/schema';
import { createAccount, createCategory, createTransaction, listTransactions } from '@/db/ledger';
import { findDueRule, unsettleOccurrence } from '@/db/dueRule';
import { createRecurringRule, listRecurringRules, runDueRecurringRules } from '@/db/recurring';
import { changeNextOccurrence } from '@/db/recurringOccurrence';
import { getStillToPayThisMonth } from '@/db/reports';
import { setDefaultCurrency } from '@/db/settings';
import { scheduledQuestion } from '@/features/recurring/askIfScheduled';

let bank: string;
let card: string;
let subs: string;
let food: string;
const entry = {
  type: 'expense' as const,
  accountId: '',
  categoryId: '',
  amountMinor: 64900,
  date: '2027-01-28',
};

beforeAll(async () => {
  await mockTestDb.execAsync(CREATE_TABLES_SQL);
  await setDefaultCurrency('INR');
  bank = (await createAccount({ name: 'Bank', type: 'bank' })).id;
  card = (await createAccount({ name: 'Card', type: 'credit_card' })).id;
  subs = (await createCategory({ name: 'Subscriptions', kind: 'expense' })).id;
  food = (await createCategory({ name: 'Food', kind: 'expense' })).id;
  Object.assign(entry, { accountId: bank, categoryId: subs });
});
beforeEach(() => mockTestDb.execAsync('DELETE FROM transactions; DELETE FROM recurring_rules;'));

const rule = (over: Partial<Parameters<typeof createRecurringRule>[0]> = {}) =>
  createRecurringRule({
    type: 'expense',
    accountId: bank,
    categoryId: subs,
    amountMinor: 64900,
    note: 'Netflix',
    frequency: 'monthly',
    intervalCount: 1,
    nextRunDate: '2027-01-31',
    ...over,
  });
const next = async () => (await listRecurringRules()).map((r) => [r.nextRunDate, r.active]);

describe('findDueRule', () => {
  it('finds the schedule an entry looks like, by account or category', async () => {
    const r = await rule();
    const found = await findDueRule(entry);
    expect(found).toMatchObject({
      ruleId: r.id,
      name: 'Netflix',
      dueDate: '2027-01-31',
      nextDate: '2027-02-28',
    });
    expect((await findDueRule({ ...entry, accountId: card }))?.ruleId).toBe(r.id);
    expect((await findDueRule({ ...entry, categoryId: food }))?.ruleId).toBe(r.id);
    expect(scheduledQuestion(found!).title).toBe('Is this your Netflix?');
  });

  it('leaves alone another amount, type or date, both others different, and a paused one', async () => {
    const r = await rule();
    for (const other of [
      { ...entry, amountMinor: 64800 },
      { ...entry, type: 'income' as const },
      { ...entry, date: '2027-01-20' },
      { ...entry, date: '2027-02-10' },
      { ...entry, accountId: card, categoryId: food },
    ]) {
      expect(await findDueRule(other)).toBeNull();
    }
    await mockTestDb.runAsync('UPDATE recurring_rules SET active = 0 WHERE id = ?', [r.id]);
    expect(await findDueRule(entry)).toBeNull();
  });

  it('needs a nearer date for a schedule that repeats often', async () => {
    await rule({ frequency: 'daily', nextRunDate: '2027-01-29' });
    expect(await findDueRule(entry)).toBeNull();
    await mockTestDb.execAsync('DELETE FROM recurring_rules');
    await rule({ frequency: 'weekly', nextRunDate: '2027-01-31' });
    expect(await findDueRule(entry)).not.toBeNull();
    expect(await findDueRule({ ...entry, date: '2027-01-27' })).toBeNull();
  });

  it('uses the amount set for the next payment alone', async () => {
    const r = await rule();
    await changeNextOccurrence(r.id, '2027-01-31', {
      kind: 'change',
      date: '2027-01-31',
      amountMinor: 70000,
    });
    expect(await findDueRule(entry)).toBeNull();
    expect((await findDueRule({ ...entry, amountMinor: 70000 }))?.oneOff.amountMinor).toBe(70000);
  });

  it('matches a transfer only between the same two accounts', async () => {
    await rule({ type: 'transfer', accountId: bank, toAccountId: card, categoryId: null });
    const paid = { ...entry, type: 'transfer' as const, toAccountId: card, categoryId: null };
    expect(await findDueRule(paid)).not.toBeNull();
    expect(await findDueRule({ ...paid, accountId: card, toAccountId: bank })).toBeNull();
  });
});

describe('an entry that is a scheduled payment', () => {
  it('links to it and moves it on, so it is neither posted nor counted again', async () => {
    const r = await rule();
    expect(await getStillToPayThisMonth('2027-01-28')).toBe(64900);
    const due = (await findDueRule(entry))!;
    const saved = await createTransaction({ ...entry, settles: due });
    expect(saved.ruleId).toBe(r.id);
    expect(await next()).toEqual([['2027-02-28', true]]);
    expect(await getStillToPayThisMonth('2027-01-28')).toBe(0);
    await runDueRecurringRules('2027-01-31');
    expect(await listTransactions({})).toHaveLength(1);

    await unsettleOccurrence(due);
    expect(await next()).toEqual([['2027-01-31', true]]);
  });

  it('changes nothing without the yes', async () => {
    await rule();
    const saved = await createTransaction(entry);
    expect(saved.ruleId).toBeNull();
    expect(await next()).toEqual([['2027-01-31', true]]);
  });

  it('ends a schedule whose last payment it was, and saves nothing if the schedule moved meanwhile', async () => {
    await rule({ endDate: '2027-02-10' });
    const due = (await findDueRule(entry))!;
    expect(due.nextDate).toBeNull();
    await createTransaction({ ...entry, settles: due });
    expect((await next())[0][1]).toBe(false);
    await expect(createTransaction({ ...entry, settles: due })).rejects.toThrow('has changed since');
    expect(await listTransactions({})).toHaveLength(1);
  });
});

describe('a payment that is not quite like its schedule', () => {
  it('finds one whose price has changed by its own note', async () => {
    const r = await rule();
    const dearer = { ...entry, amountMinor: 79900 };
    expect((await findDueRule({ ...dearer, note: ' netflix ' }))?.ruleId).toBe(r.id);
    expect(await findDueRule({ ...dearer, note: 'Prime' })).toBeNull();
    expect(await findDueRule({ ...dearer, note: '' })).toBeNull();
    // With both on offer, the one with the same amount is asked about.
    const same = await rule({ note: 'Prime', amountMinor: 79900 });
    expect((await findDueRule({ ...dearer, note: 'Netflix' }))?.ruleId).toBe(same.id);
  });

  it('finds a yearly bill paid weeks ahead, but not a monthly one', async () => {
    const yearly = await rule({ frequency: 'yearly', nextRunDate: '2027-02-20' });
    expect(await findDueRule(entry)).toMatchObject({ ruleId: yearly.id, nextDate: '2028-02-20' });
    expect(await findDueRule({ ...entry, date: '2027-01-10' })).toBeNull();
    await mockTestDb.execAsync('DELETE FROM recurring_rules');
    await rule({ nextRunDate: '2027-02-10' });
    expect(await findDueRule(entry)).toBeNull();
  });

  it('never takes a figure in another currency for the same amount', async () => {
    await rule();
    const usd = (await createAccount({ name: 'Dollars', type: 'bank', currency: 'USD' })).id;
    expect(await findDueRule({ ...entry, accountId: usd })).toBeNull();
  });

  it('offers the next schedule alike once one is spoken for', async () => {
    const a = await rule({ note: 'Gym A' });
    const b = await rule({ note: 'Gym B' });
    const first = (await findDueRule(entry))!;
    const second = (await findDueRule(entry, new Set([first.ruleId])))!;
    expect(new Set([first.ruleId, second.ruleId])).toEqual(new Set([a.id, b.id]));
    expect(await findDueRule(entry, new Set([a.id, b.id]))).toBeNull();
  });

  it('says the schedule ends, and names the year of a date in another one', async () => {
    await rule({ endDate: '2027-02-10' });
    const due = (await findDueRule(entry))!;
    // Asked in December, January's date is in another year.
    jest.useFakeTimers({ doNotFake: REAL_TIMERS, now: new Date(2026, 11, 31, 12) });
    const q = scheduledQuestion(due);
    jest.useRealTimers();
    expect(q.message).toContain('Say yes and the schedule ends here');
    expect(q.message).toContain(String(2027));
  });

  it('leaves the schedule alone when an undo comes after it moved on again', async () => {
    const r = await rule();
    const due = (await findDueRule(entry))!;
    await createTransaction({ ...entry, settles: due });
    await changeNextOccurrence(r.id, '2027-02-28', { kind: 'skip' });
    await unsettleOccurrence(due);
    expect(await next()).toEqual([['2027-03-31', true]]);
    // Nor twice, nor for a schedule deleted since.
    await mockTestDb.execAsync('DELETE FROM recurring_rules');
    await expect(unsettleOccurrence(due)).resolves.toBeUndefined();
  });
});
