/**
 * Onboarding's month step on real SQLite: pay already paid this month is recorded, the next pay and rent become
 * monthly entries that ask first, a 31st clamps to a short month, and with no account nothing is saved.
 */
import { createRealDataTestDb } from '@/test-support/realDataTestDb';

const mockTestDb = createRealDataTestDb();
jest.mock('@/db/client', () => ({ getDb: async () => mockTestDb }));
jest.mock('@/lib/notifications', () => ({ rebuildNotifications: async () => {} }));

import { CREATE_TABLES_SQL } from '@/db/schema';
import { createAccount, createCategory, listTransactions } from '@/db/ledger';
import { listRecurringRules } from '@/db/recurring';
import { dayThisMonth, ordinalDay, saveStarterMonth, type StarterMonthDone } from './starterMonth';

beforeAll(async () => {
  await mockTestDb.execAsync(CREATE_TABLES_SQL);
  await createCategory({ name: 'Salary', kind: 'income' });
  await createCategory({ name: 'Rent', kind: 'expense' });
});

it('says a day as it is said, and clamps a 31st to a short month', () => {
  expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 31].map(ordinalDay)).toEqual([
    '1st',
    '2nd',
    '3rd',
    '4th',
    '11th',
    '12th',
    '13th',
    '21st',
    '22nd',
    '23rd',
    '31st',
  ]);
  expect(dayThisMonth('2027-02-10', 31)).toBe('2027-02-28');
  expect(dayThisMonth('2026-12-10', 5)).toBe('2026-12-05');
});

it('saves nothing when there is no account for the money to land in', async () => {
  await saveStarterMonth({ payMinor: 50_000_00, payDay: 1, rentMinor: 0, rentDay: 1 }, '2026-12-10');
  expect(await listRecurringRules()).toEqual([]);
});

it('records pay that is already in, and sets up the next pay and rent to ask first', async () => {
  const bank = await createAccount({ name: 'Bank account', type: 'bank', openingBalanceMinor: 0 });
  await saveStarterMonth({ payMinor: 60_000_00, payDay: 1, rentMinor: 18_000_00, rentDay: 15 }, '2026-12-10');

  const income = (await listTransactions()).filter((t) => t.type === 'income');
  expect(income.map((t) => [t.date, t.amountMinor, t.accountId])).toEqual([
    ['2026-12-01', 60_000_00, bank.id],
  ]);

  const rules = await listRecurringRules();
  const byNote = Object.fromEntries(rules.map((r) => [r.note, r]));
  expect(byNote.Pay).toMatchObject({ type: 'income', nextRunDate: '2027-01-01', postingMode: 'confirm' });
  expect(byNote.Rent).toMatchObject({ type: 'expense', nextRunDate: '2026-12-15', postingMode: 'confirm' });
});

it('pay still to come records nothing yet, and rent already due waits for next month', async () => {
  await mockTestDb.execAsync('DELETE FROM recurring_rules; DELETE FROM transactions;');
  await saveStarterMonth({ payMinor: 40_000_00, payDay: 28, rentMinor: 9_000_00, rentDay: 3 }, '2026-12-10');
  expect((await listTransactions()).filter((t) => t.type === 'income')).toEqual([]);
  const byNote = Object.fromEntries((await listRecurringRules()).map((r) => [r.note, r]));
  expect(byNote.Pay.nextRunDate).toBe('2026-12-28');
  expect(byNote.Rent.nextRunDate).toBe('2027-01-03');
});

it('keeps a 31st as the real day when the next pay and rent land in a shorter month', async () => {
  await mockTestDb.execAsync('DELETE FROM recurring_rules; DELETE FROM transactions;');
  await saveStarterMonth({ payMinor: 40_000_00, payDay: 31, rentMinor: 9_000_00, rentDay: 30 }, '2027-02-10');
  const byNote = Object.fromEntries((await listRecurringRules()).map((r) => [r.note, r]));
  expect(byNote.Pay).toMatchObject({ nextRunDate: '2027-02-28', anchorDay: 31 });
  expect(byNote.Rent).toMatchObject({ nextRunDate: '2027-02-28', anchorDay: 30 });
});

it('a retry after a failure part way saves only what is left, never pay twice', async () => {
  await mockTestDb.execAsync('DELETE FROM recurring_rules; DELETE FROM transactions;');
  const input = { payMinor: 40_000_00, payDay: 1, rentMinor: 9_000_00, rentDay: 5 };
  const done = new Set() as StarterMonthDone;
  await mockTestDb.execAsync(
    "CREATE TRIGGER block_rules BEFORE INSERT ON recurring_rules BEGIN SELECT RAISE(ABORT, 'disk full'); END;"
  );
  await expect(saveStarterMonth(input, '2026-12-10', done)).rejects.toThrow('disk full');
  await mockTestDb.execAsync('DROP TRIGGER block_rules;');
  await saveStarterMonth(input, '2026-12-10', done);
  expect((await listTransactions()).filter((t) => t.type === 'income')).toHaveLength(1);
  expect(await listRecurringRules()).toHaveLength(2);
});

it('pay already recorded waits for next month when its day is moved later before the retry', async () => {
  await mockTestDb.execAsync('DELETE FROM recurring_rules; DELETE FROM transactions;');
  const input = { payMinor: 40_000_00, payDay: 1, rentMinor: 0, rentDay: 5 };
  const done = new Set() as StarterMonthDone;
  await mockTestDb.execAsync(
    "CREATE TRIGGER block_rules BEFORE INSERT ON recurring_rules BEGIN SELECT RAISE(ABORT, 'disk full'); END;"
  );
  await expect(saveStarterMonth(input, '2026-12-10', done)).rejects.toThrow('disk full');
  await mockTestDb.execAsync('DROP TRIGGER block_rules;');
  await saveStarterMonth({ ...input, payDay: 28 }, '2026-12-10', done);
  expect((await listTransactions()).filter((t) => t.type === 'income')).toHaveLength(1);
  expect((await listRecurringRules()).map((r) => r.nextRunDate)).toEqual(['2027-01-28']);
});
