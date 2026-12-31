/**
 * A phone still on the first version, with something in every table, opens today's app; and a backup that version made
 * (format 1) restores on a new phone. Both must hold the same money as before, to the paisa.
 */
import { createRealDataTestDb, type AsyncDb } from '@/test-support/realDataTestDb';
import { FIRST_TABLES_SQL } from '@/test-support/firstSchema';
import { REPAIRS_VERSION, runMigrations } from '@/db/client';
import { CREATE_TABLES_SQL } from '@/db/schema';
import { listAccounts } from '@/db/accounts';
import { listBudgetsForMonth } from '@/db/budgets';
import { getPeriodSummary } from '@/db/reports';
import { listLoans, getLoanSchedule } from '@/db/loanQueries';
import { listPeople } from '@/db/people';
import { listRecurringRules } from '@/db/recurring';
import { listSavingsGoals } from '@/db/savingsGoals';
import { createTransaction, listTransactions } from '@/db/ledger';
import { buildBackupSnapshot, restoreFromSnapshot, type BackupSnapshot } from '@/lib/backup';

let mockDb: AsyncDb;
jest.mock('expo-sqlite', () => ({}));
jest.mock('expo-file-system', () => ({}));
jest.mock('@/db/client', () => ({
  ...jest.requireActual('@/db/client'),
  getDb: () => Promise.resolve(mockDb),
}));

beforeAll(() =>
  jest.useFakeTimers({ now: new Date('2026-10-20T09:00:00'), doNotFake: ['nextTick', 'setImmediate'] })
);
afterAll(() => jest.useRealTimers());

const OLD_DATA = `
  INSERT INTO settings (key, value) VALUES ('default_currency', 'INR'), ('accent_color', 'mint');
  INSERT INTO accounts (id, name, type, opening_balance_minor) VALUES
    ('bank', 'Bank', 'bank', 10000050), ('save', 'Savings', 'savings', 500000);
  INSERT INTO accounts (id, name, type, opening_balance_minor, credit_limit_minor, statement_day, due_day)
    VALUES ('card', 'Card', 'credit_card', 0, 10000000, 5, 25);
  INSERT INTO categories (id, name, kind, icon, color, is_sensitive) VALUES
    ('food', 'Food & Dining', 'expense', 'food', '#F97316', 0),
    ('pay', 'Salary', 'income', 'cash', '#22C55E', 1),
    ('emi', 'Loan EMI', 'expense', 'bank', '#78350F', 0),
    ('other', 'Other Income', 'income', 'cash', '#86EFAC', 0),
    ('own', 'Tea', 'expense', 'tag', '#123456', 0);
  INSERT INTO people (id, name) VALUES ('p', 'Asha');
  INSERT INTO loans (id, direction, counterparty, principal_minor, interest_rate_annual_bp, tenure_months, start_date,
      emi_amount_minor, outstanding_principal_minor, linked_account_id)
    VALUES ('l', 'borrowed', 'City Bank', 300000, 0, 3, '2026-08-31', 100000, 200000, 'bank');
  INSERT INTO transactions (id, type, account_id, to_account_id, category_id, amount_minor, date, note, loan_id) VALUES
    ('t1', 'income', 'bank', NULL, 'pay', 5000000, '2026-10-01', 'October pay', NULL),
    ('t2', 'expense', 'bank', NULL, 'food', 12345, '2026-10-02', 'Lunch', NULL),
    ('t3', 'expense', 'card', NULL, 'own', 2050, '2026-10-03', '', NULL),
    ('t4', 'transfer', 'bank', 'save', NULL, 100000, '2026-10-04', '', NULL),
    ('t5', 'income', 'bank', NULL, 'other', 300000, '2026-08-31', '', 'l'),
    ('t6', 'expense', 'bank', NULL, 'emi', 100000, '2026-09-30', '', NULL);
  INSERT INTO loan_payments (id, loan_id, transaction_id, installment_number, due_date, paid_date, emi_amount_minor,
      principal_component_minor, interest_component_minor, outstanding_after_minor, status) VALUES
    ('i1', 'l', 't6', 1, '2026-09-30', '2026-09-30', 100000, 100000, 0, 200000, 'paid'),
    ('i2', 'l', NULL, 2, '2026-10-31', NULL, 100000, 100000, 0, 100000, 'pending'),
    ('i3', 'l', NULL, 3, '2026-12-01', NULL, 100000, 100000, 0, 0, 'pending');
  INSERT INTO savings_goals (id, name, target_amount_minor, current_amount_minor) VALUES ('g', 'Trip', 1000000, 250000);
  INSERT INTO budgets (id, category_id, period_month, limit_amount_minor) VALUES ('b', 'food', '2026-10', 50000);
  INSERT INTO person_ledger_entries (id, person_id, amount_minor, date, note) VALUES ('pe', 'p', 70000, '2026-10-05', 'Cab');
  INSERT INTO recurring_rules (id, type, account_id, category_id, amount_minor, note, frequency, next_run_date)
    VALUES ('r', 'expense', 'bank', 'food', 9900, 'Milk', 'monthly', '2026-11-30');
`;

async function firstVersionPhone(): Promise<AsyncDb> {
  const db = createRealDataTestDb();
  await db.execAsync(FIRST_TABLES_SQL);
  await db.execAsync(OLD_DATA);
  return db;
}

/** Opening the app: the tables, then every step for older installs, as initDb does. */
async function openToday(db: AsyncDb): Promise<AsyncDb> {
  await db.execAsync(CREATE_TABLES_SQL);
  await db.withTransactionAsync((tx) => runMigrations(tx));
  return db;
}

async function expectTheSameMoney() {
  const accounts = await listAccounts();
  const balance = Object.fromEntries(accounts.map((a) => [a.id, a.currentBalanceMinor]));
  // Bank: 100,000.50 + 50,000 pay - 123.45 lunch - 1,000 to savings + 3,000 loan - 1,000 EMI.
  expect(balance).toEqual({ bank: 15087705, save: 600000, card: -2050 });
  // The loan's money and the transfer are neither income nor spending; the EMI was September's.
  const october = await getPeriodSummary({ start: '2026-10-01', end: '2026-10-31' });
  expect(october).toMatchObject({ incomeMinor: 5000000, expenseMinor: 14395 });
  expect(await listTransactions({})).toHaveLength(6);

  const [loan] = await listLoans();
  expect(loan).toMatchObject({ id: 'l', outstandingPrincipalMinor: 200000, status: 'active' });
  // #3 was dated 1 December by the first version's month sums.
  expect((await getLoanSchedule('l')).map((i) => [i.dueDate, i.status])).toEqual([
    ['2026-09-30', 'paid'],
    ['2026-10-31', 'pending'],
    ['2026-11-30', 'pending'],
  ]);
  expect(await listPeople()).toEqual([expect.objectContaining({ name: 'Asha', balanceMinor: 70000 })]);
  const [goal] = await listSavingsGoals();
  expect(goal).toMatchObject({ name: 'Trip', currentAmountMinor: 250000 });
  expect(goal.icon && goal.color).toBeTruthy();
  const [budget] = await listBudgetsForMonth('2026-10');
  expect(budget).toMatchObject({ spentMinor: 12345 });
  expect(budget.budget.limitAmountMinor).toBe(50000);
  const [rule] = await listRecurringRules();
  expect(rule).toMatchObject({ amountMinor: 9900, nextRunDate: '2026-11-30', active: true });
  const colours = await mockDb.getAllAsync(
    "SELECT id, color FROM categories WHERE id IN ('food', 'own') ORDER BY id"
  );
  expect(colours).toEqual([
    { id: 'food', color: '#FF9E7D' },
    { id: 'own', color: '#123456' },
  ]);
  expect(await mockDb.getAllAsync('PRAGMA foreign_key_check')).toEqual([]);
}

it('opens a phone still on the first version with every figure as it was, and can be written to and backed up', async () => {
  mockDb = await openToday(await firstVersionPhone());
  await expectTheSameMoney();
  expect(await mockDb.getAllAsync("SELECT value FROM settings WHERE key = 'repairs_version'")).toEqual([
    { value: String(REPAIRS_VERSION) },
  ]);

  // Opening it again changes nothing.
  await openToday(mockDb);
  await expectTheSameMoney();

  // Its own backup goes onto a new phone.
  const snapshot = await buildBackupSnapshot();
  mockDb = await openToday(createRealDataTestDb());
  expect(await restoreFromSnapshot(snapshot)).toMatchObject({ skippedColumns: [], emptiedTables: [] });
  await expectTheSameMoney();

  await createTransaction({
    type: 'expense',
    accountId: 'bank',
    categoryId: 'food',
    amountMinor: 100,
    date: '2026-10-20',
  });
  expect(await listTransactions({})).toHaveLength(7);
});

it('restores a backup the first version made, over a phone with other data', async () => {
  const old = await firstVersionPhone();
  const tables: Record<string, unknown[]> = {};
  const names = await old.getAllAsync<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table'"
  );
  for (const { name } of names) tables[name] = await old.getAllAsync(`SELECT * FROM ${name}`);
  const file = JSON.stringify({ formatVersion: 1, exportedAt: '2026-10-19T10:00:00.000Z', tables });

  mockDb = await openToday(createRealDataTestDb());
  await mockDb.execAsync("INSERT INTO accounts (id, name, type) VALUES ('mine', 'Mine', 'cash')");
  const result = await restoreFromSnapshot(JSON.parse(file) as BackupSnapshot);
  expect(result.skippedColumns).toEqual([]);
  // The next launch runs the steps for older data, since a restore clears their stamp.
  await openToday(mockDb);
  await expectTheSameMoney();
});
