/** Older backup formats, exports with nothing in the app, loan undo and money out of an investment. */
import { createRealDataTestDb } from '@/test-support/realDataTestDb';
let mockDb = createRealDataTestDb();
const mockPrint = jest.fn();
jest.mock('expo-sqlite', () => ({}));
jest.mock('expo-print', () => ({ printToFileAsync: (...a: unknown[]) => mockPrint(...a) }));
jest.mock('expo-file-system', () => ({ Paths: {}, Directory: class {}, File: class {} }));
jest.mock('./client', () => ({ ...jest.requireActual('./client'), getDb: async () => mockDb }));
jest.mock('@/lib/notifications', () => ({ rebuildNotifications: jest.fn(async () => true) }));

import * as XLSX from 'xlsx-js-style';
import { runMigrations } from './client';
import { CREATE_TABLES_SQL } from './schema';
import { listAccounts } from './accounts';
import { createTransaction, listTransactions } from './ledger';
import { createLoan, getLoanById, getLoanSchedule, payInstallment, undoInstallmentPayment } from './loans';
import { getNetWorthTrend, getSpendByMonth } from './reportTrends';
import { getPeriodSummary } from './reports';
import { addValuation } from './valuations';
import { createSavingsGoal, contributeToGoal, listSavingsGoals } from './savingsGoals';
import { buildBackupSnapshot, restoreFromSnapshot, type BackupSnapshot } from '@/lib/backup';
import { generateExportWorkbookBytes } from '@/lib/exportExcel';
import { generateReportPdf } from '@/lib/exportPdf';
import { resetSettingsCache } from './settings';

const fresh = async () => {
  mockDb = createRealDataTestDb();
  resetSettingsCache();
  await mockDb.execAsync(CREATE_TABLES_SQL);
  await mockDb.withTransactionAsync((tx) => runMigrations(tx as never));
};
beforeEach(async () => {
  jest.useFakeTimers({ now: new Date('2026-12-30T12:00:00'), doNotFake: ['nextTick', 'setImmediate'] });
  mockPrint.mockReset();
  await fresh();
});
afterEach(() => jest.useRealTimers());

const seed = () =>
  mockDb.execAsync(`INSERT INTO accounts (id,name,type,currency,opening_balance_minor,tracked) VALUES
      ('bank','Bank','bank','INR',1000000,0),('fund','Fund','savings','INR',0,1);
    INSERT INTO categories (id,name,kind) VALUES ('meals','Meals','expense');`);
const balances = async () =>
  Object.fromEntries((await listAccounts()).map((a) => [a.id, a.currentBalanceMinor]));

describe('an app with nothing in it', () => {
  it('makes an Excel file with no broken cell, and says plainly that there is nothing for a PDF', async () => {
    for (const period of [
      { kind: 'all' },
      { kind: 'year', year: 2026 },
      { kind: 'month', year: 2026, month: 12 },
    ] as const) {
      const book = XLSX.read(await generateExportWorkbookBytes(period), { type: 'array' });
      expect(book.SheetNames.length).toBeGreaterThan(0);
      const text = book.SheetNames.map((name) => XLSX.utils.sheet_to_csv(book.Sheets[name])).join('\n');
      expect(text).not.toMatch(/NaN|undefined|Infinity|Invalid|#REF|#DIV/);
      await expect(
        generateReportPdf(period, { primary: '#8FCBFF', secondary: '#8FE8C8', dot: '#F0876A' } as never)
      ).rejects.toThrow('no entries');
    }
    expect(mockPrint).not.toHaveBeenCalled();
  });
});

describe('backups of formats 2 to 7', () => {
  // Tables that came after the first version; an older file simply lacks them.
  const LATER = [
    'account_valuations',
    'balance_corrections',
    'loan_rate_changes',
    'loan_changes',
    'refund_expectations',
    'refund_receipts',
    'goal_activity',
    'annual_bill_goals',
    'wishlist_items',
    'wish_prices',
    'wish_preferences',
  ];
  it.each([2, 3, 4, 5, 6, 7])('restores format %i with none of the later tables', async (formatVersion) => {
    await seed();
    await createTransaction({
      type: 'expense',
      accountId: 'bank',
      categoryId: 'meals',
      amountMinor: 25000,
      date: '2026-12-01',
    });
    const goal = await createSavingsGoal({
      name: 'Trip',
      targetAmountMinor: 100000,
      targetDate: null,
      linkedAccountId: null,
    });
    await contributeToGoal(goal.id, 30000);
    const loan = await createLoan({
      direction: 'borrowed',
      counterparty: 'City Bank',
      principalMinor: 300000,
      interestRateAnnualBp: 0,
      tenureMonths: 3,
      startDate: '2026-10-31',
      linkedAccountId: 'bank',
    });
    const [first] = await getLoanSchedule(loan.id);
    await payInstallment(first.id, { accountId: 'bank', categoryId: 'meals', paidDate: '2026-11-30' });
    const before = await balances();
    const entries = (await listTransactions({})).length;
    const file = JSON.parse(JSON.stringify(await buildBackupSnapshot())) as BackupSnapshot;
    file.formatVersion = formatVersion;
    for (const table of LATER) delete file.tables[table];

    await fresh();
    await seedOther();
    expect((await restoreFromSnapshot(file)).skippedColumns).toEqual([]);
    await mockDb.withTransactionAsync((tx) => runMigrations(tx as never));
    expect(await balances()).toEqual(before);
    expect(await listTransactions({})).toHaveLength(entries);
    expect(await getLoanById(loan.id)).toMatchObject({ outstandingPrincipalMinor: 200000 });
    expect((await listSavingsGoals())[0]).toMatchObject({ name: 'Trip', currentAmountMinor: 30000 });
    expect(await mockDb.getAllAsync('PRAGMA foreign_key_check')).toEqual([]);
  });
  const seedOther = () =>
    mockDb.execAsync("INSERT INTO accounts (id,name,type) VALUES ('mine','Mine','cash')");
});

it('undoing the last EMI reopens the loan and puts the money back', async () => {
  await seed();
  const loan = await createLoan({
    direction: 'borrowed',
    counterparty: 'City Bank',
    principalMinor: 200000,
    interestRateAnnualBp: 1200,
    tenureMonths: 2,
    startDate: '2026-10-30',
    linkedAccountId: 'bank',
  });
  const [one, two] = await getLoanSchedule(loan.id);
  await payInstallment(one.id, { accountId: 'bank', categoryId: 'meals', paidDate: '2026-11-30' });
  const between = [await balances(), await getLoanSchedule(loan.id), await getLoanById(loan.id)];
  await payInstallment(two.id, { accountId: 'bank', categoryId: 'meals', paidDate: '2026-12-30' });
  expect(await getLoanById(loan.id)).toMatchObject({ status: 'closed', outstandingPrincipalMinor: 0 });
  await undoInstallmentPayment(two.id);
  expect([await balances(), await getLoanSchedule(loan.id), await getLoanById(loan.id)]).toEqual(between);
  await expect(undoInstallmentPayment(two.id)).rejects.toThrow('has not been paid');
});

it('money taken out of an investment moves to the bank: neither income nor spending, same net worth', async () => {
  await seed();
  const move = (accountId: string, toAccountId: string, amountMinor: number, date: string) =>
    createTransaction({ type: 'transfer', accountId, toAccountId, amountMinor, date });
  await move('bank', 'fund', 500000, '2026-12-01');
  await addValuation('fund', { valueMinor: 600000, date: '2026-12-10' });
  const worth = async () => (await getNetWorthTrend(1)).at(-1);
  const before = await worth();
  await move('fund', 'bank', 200000, '2026-12-20');
  expect(await worth()).toEqual(before);
  expect((await balances()).bank).toBe(700000);
  expect(await getPeriodSummary({ start: '2026-12-01', end: '2026-12-31' })).toMatchObject({
    incomeMinor: 0,
    expenseMinor: 0,
  });
});

it('the month picker of someone whose only entry is dated later has no first month to fade from', async () => {
  await seed();
  await createTransaction({
    type: 'expense',
    accountId: 'bank',
    categoryId: 'meals',
    amountMinor: 100,
    date: '2026-12-31',
  });
  const { byMonth, firstMonth } = await getSpendByMonth();
  expect([byMonth.size, firstMonth]).toEqual([0, null]);
});
