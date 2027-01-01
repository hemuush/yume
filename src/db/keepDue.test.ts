/** Deleting a scheduled entry to record it again: the schedule steps back, waits, and never loses or doubles a month. */
import { createRealDataTestDb } from '@/test-support/realDataTestDb';

const mockTestDb = createRealDataTestDb();
jest.mock('@/db/client', () => ({ getDb: async () => mockTestDb }));
jest.mock('@/lib/notifications', () => ({ rebuildNotifications: async () => true }));

import { CREATE_TABLES_SQL } from '@/db/schema';
import {
  createAccount,
  createCategory,
  deleteTransaction,
  listTransactions,
  restoreTransaction,
} from '@/db/ledger';
import { getKeepDueOffer } from '@/db/keepDue';
import { restoreDeletedEntry } from '@/db/recentlyDeleted';
import { createRecurringRule, listRecurringRules, runDueRecurringRules } from '@/db/recurring';
import { changeNextOccurrence } from '@/db/recurringOccurrence';
import { setDefaultCurrency } from '@/db/settings';

let bank: string;
let subs: string;

beforeAll(async () => {
  await mockTestDb.execAsync(CREATE_TABLES_SQL);
  await setDefaultCurrency('INR');
  bank = (await createAccount({ name: 'Bank', type: 'bank' })).id;
  subs = (await createCategory({ name: 'Subscriptions', kind: 'expense' })).id;
});
beforeEach(() =>
  mockTestDb.execAsync('DELETE FROM transactions; DELETE FROM recurring_rules; DELETE FROM deleted_entries;')
);

const rule = (over: Partial<Parameters<typeof createRecurringRule>[0]> = {}) =>
  createRecurringRule({
    type: 'expense',
    accountId: bank,
    categoryId: subs,
    amountMinor: 500000,
    note: 'SIP',
    frequency: 'monthly',
    intervalCount: 1,
    nextRunDate: '2026-01-01',
    ...over,
  });
const theRule = async () => (await listRecurringRules())[0];
const dates = async () => (await listTransactions()).map((t) => t.date).sort();
const posted = async (date: string) => (await listTransactions()).find((t) => t.date === date)!;

it('keeps the month due: not posted again by itself, and recording it moves on by one month only', async () => {
  const r = await rule();
  await runDueRecurringRules('2026-01-01');
  const entry = await posted('2026-01-01');
  expect(await getKeepDueOffer(entry.id)).toMatchObject({ dueDate: '2026-01-01', nextDate: '2026-02-01' });

  await deleteTransaction(entry.id, { keepDue: true });
  expect(await theRule()).toMatchObject({ nextRunDate: '2026-01-01', held: true });
  expect(await runDueRecurringRules('2026-01-15')).toBe(0);
  expect(await dates()).toEqual([]);

  await changeNextOccurrence(r.id, '2026-01-01', {
    kind: 'confirm',
    date: '2026-01-02',
    amountMinor: 500000,
  });
  expect(await theRule()).toMatchObject({ nextRunDate: '2026-02-01' });
  expect((await theRule()).held).toBeUndefined();
  expect(await runDueRecurringRules('2026-02-01')).toBe(1);
  expect(await dates()).toEqual(['2026-01-02', '2026-02-01']);
});

it('leaves the schedule ahead on a plain delete', async () => {
  await rule();
  await runDueRecurringRules('2026-01-01');
  await deleteTransaction((await posted('2026-01-01')).id);
  expect((await theRule()).nextRunDate).toBe('2026-02-01');
});

it.each([
  ['Undo', async (snapshot: Awaited<ReturnType<typeof deleteTransaction>>) => restoreTransaction(snapshot)],
  [
    'Recently deleted',
    async (snapshot: Awaited<ReturnType<typeof deleteTransaction>>) =>
      restoreDeletedEntry(String(snapshot.row.id)),
  ],
])('moves on again when the entry comes back by %s', async (_, restore) => {
  await rule();
  await runDueRecurringRules('2026-01-01');
  const snapshot = await deleteTransaction((await posted('2026-01-01')).id, { keepDue: true });
  await restore(snapshot);
  expect((await theRule()).nextRunDate).toBe('2026-02-01');
  expect(await runDueRecurringRules('2026-01-15')).toBe(0);
  expect(await dates()).toEqual(['2026-01-01']);
});

it('does not move twice when the run was recorded before the old entry came back', async () => {
  const r = await rule({ postingMode: 'confirm' });
  await changeNextOccurrence(r.id, '2026-01-01', {
    kind: 'confirm',
    date: '2026-01-01',
    amountMinor: 500000,
  });
  const snapshot = await deleteTransaction((await posted('2026-01-01')).id, { keepDue: true });
  await changeNextOccurrence(r.id, '2026-01-01', {
    kind: 'confirm',
    date: '2026-01-03',
    amountMinor: 500000,
  });
  await restoreTransaction(snapshot);
  expect((await theRule()).nextRunDate).toBe('2026-02-01');
});

it('offers nothing for an older entry, after a skip, or over a one-off change', async () => {
  const r = await rule();
  await runDueRecurringRules('2026-02-01');
  expect(await getKeepDueOffer((await posted('2026-01-01')).id)).toBeNull();
  const latest = (await posted('2026-02-01')).id;
  expect(await getKeepDueOffer(latest)).not.toBeNull();
  await changeNextOccurrence(r.id, '2026-03-01', { kind: 'change', date: '2026-03-05', amountMinor: 500000 });
  expect(await getKeepDueOffer(latest)).toBeNull();
  await changeNextOccurrence(r.id, '2026-03-05', { kind: 'skip' });
  expect(await getKeepDueOffer(latest)).toBeNull();
});

it('brings an ended schedule back for its last run', async () => {
  await rule({ endDate: '2026-01-01' });
  await runDueRecurringRules('2026-01-01');
  const entry = await posted('2026-01-01');
  const snapshot = await deleteTransaction(entry.id, { keepDue: true });
  expect(await theRule()).toMatchObject({ nextRunDate: '2026-01-01', active: true });
  await restoreTransaction(snapshot);
  expect(await theRule()).toMatchObject({ active: false });
});

it('steps a yearly bill back a year', async () => {
  await rule({ frequency: 'yearly' });
  await runDueRecurringRules('2026-01-01');
  await deleteTransaction((await posted('2026-01-01')).id, { keepDue: true });
  expect((await theRule()).nextRunDate).toBe('2026-01-01');
});
