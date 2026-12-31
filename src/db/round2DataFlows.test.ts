import { createRealDataTestDb } from '@/test-support/realDataTestDb';
let mockDb = createRealDataTestDb();
jest.mock('./client', () => ({ getDb: async () => mockDb }));
jest.mock('@/lib/notifications', () => ({ rebuildNotifications: jest.fn(async () => true) }));

import { CREATE_TABLES_SQL } from './schema';
import { getAccountBalance } from './accounts';
import { createTransaction, deleteTransaction } from './ledger';
import { listDeletedEntries, restoreDeletedEntry } from './recentlyDeleted';
import { deleteEntries, moveEntriesToCategory, undoBulkChange } from './bulkEntries';
import { queueSpendAlerts } from './spendAlerts';
import { resolveQueuedSpendAlerts } from './queuedSpendAlerts';
import { getAlertQueue, resetSettingsCache } from './settings';
import { createBudget, listBudgetsForMonth } from './budgets';
import { carryBudgetsForward } from './budgetCarry';
import { listBudgetSuggestions } from './budgetSuggestions';
import { findStartingBalances, moveToOpeningBalance, undoMoveToOpeningBalance } from './tidyUp';
import { createRecurringRule, listRecurringRules, setRecurringRuleActive } from './recurring';
import { changeNextOccurrence, undoOccurrenceChange } from './recurringOccurrence';
import { buyWish, listWishes, saveWish } from './wishlist';
import { contributeToGoal, createSavingsGoal, listSavingsGoals } from './savingsGoals';
import {
  createPerson,
  deleteLedgerEntry,
  listPeople,
  recordMoneyGivenToPerson,
  recordMoneyReceivedFromPerson,
  restoreLedgerEntry,
} from './people';
import { archiveCategory, deleteCategory } from './categories';
import { buildExportWorkbook } from '@/lib/exportExcel';
import { computeReport } from '@/lib/report/reportData';
import { loadReportInput } from '@/lib/report/loadReportInput';
import { getPeriodSummary } from './reports';
import { planNotifications } from '@/lib/notificationPlan';

const at = (y: number, m: number, d: number, h = 12) => jest.setSystemTime(new Date(y, m - 1, d, h));
const spend = (amountMinor: number, date: string, categoryId = 'food', accountId = 'bank') =>
  createTransaction({ type: 'expense', accountId, categoryId, amountMinor, date });
const prefs = {
  morningEnabled: true,
  morningHour: 9,
  morningMinute: 0,
  eveningEnabled: false,
  eveningHour: 20,
  eveningMinute: 0,
  overspendAlerts: true,
  billAlerts: true,
};

beforeEach(async () => {
  jest.useFakeTimers();
  at(2026, 12, 30);
  mockDb = createRealDataTestDb();
  resetSettingsCache();
  await mockDb.execAsync(CREATE_TABLES_SQL);
  await mockDb.execAsync(`INSERT INTO accounts (id,name,type,currency,opening_balance_minor) VALUES
      ('bank','Bank','bank','INR',1000000),('cash','Cash','cash','INR',0),('save','Savings','savings','INR',500000);
    INSERT INTO categories (id,name,kind) VALUES ('food','Food','expense'),('fun','Fun','expense'),
      ('old','Opening balance','income'),('pay','Salary','income');
    INSERT INTO categories (id,name,kind,parent_id) VALUES ('lunch','Lunch','expense','food');`);
});
afterEach(() => jest.useRealTimers());

describe('spending alerts that go out after their month ended', () => {
  const planned = async (now: Date) => {
    const alerts = await resolveQueuedSpendAlerts(await getAlertQueue());
    return planNotifications({ prefs, loans: [], alerts, loggedToday: true, now });
  };

  it('names the month of a budget that is over by the time it is said', async () => {
    at(2026, 12, 31, 21);
    await createBudget({
      categoryId: 'food',
      periodMonth: '2026-12',
      limitAmountMinor: 100000,
      rollover: false,
    });
    await spend(85000, '2026-12-31');
    await queueSpendAlerts('food');
    const { notifications, waitingAlerts } = await planned(new Date());
    expect(notifications[0].id).toBe('yume-2027-01-01-morning');
    expect(notifications[0].title).toBe('Food ended December with ₹150 left in its budget');
    // What waits in the queue is plain data.
    expect(waitingAlerts[0]).not.toHaveProperty('wordsOn');

    await spend(35000, '2026-12-31');
    await queueSpendAlerts('food');
    expect((await planned(new Date())).notifications[0]).toMatchObject({
      title: 'Food went ₹200 over its December budget',
      body: '₹1,200 spent of ₹1,000.',
    });
  });

  it('counts the days to go from the day it is said', async () => {
    at(2026, 12, 29, 21);
    await createBudget({
      categoryId: 'food',
      periodMonth: '2026-12',
      limitAmountMinor: 100000,
      rollover: false,
    });
    await spend(85000, '2026-12-29');
    await queueSpendAlerts('food');
    expect((await planned(new Date())).notifications[0].body).toBe('₹850 of ₹1,000 used, with 1 day to go.');
  });

  it('says which months a jump was between', async () => {
    at(2026, 12, 31, 21);
    await spend(100000, '2026-11-10');
    await spend(200000, '2026-12-31');
    await queueSpendAlerts('food');
    const [first] = (await planned(new Date())).notifications;
    expect(first.title).toMatch(/^Food was up .+ in December$/);
    expect(first.body).toBe('More than you spent on it in all of November.');
  });
});

it('checks the budget of the category a stranded entry is put back under', async () => {
  await createBudget({
    categoryId: 'fun',
    periodMonth: '2026-12',
    limitAmountMinor: 100000,
    rollover: false,
  });
  const entry = await spend(120000, '2026-12-20');
  await deleteTransaction(entry.id);
  await mockDb.runAsync("DELETE FROM categories WHERE id IN ('lunch')");
  await mockDb.runAsync("DELETE FROM categories WHERE id = 'food'");
  await restoreDeletedEntry(entry.id, new Date(), { categoryId: 'fun' });
  expect((await getAlertQueue()).map((a) => a.source)).toEqual([
    expect.objectContaining({ kind: 'budget', level: 'over' }),
  ]);
});

it('leaves an old balance dated later out of Tidy up until its day', async () => {
  const income = (amountMinor: number, date: string) =>
    createTransaction({ type: 'income', accountId: 'bank', categoryId: 'old', amountMinor, date });
  await income(50000, '2026-12-01');
  await income(70000, '2027-01-01');
  const before = await getAccountBalance('bank');
  const [group] = await findStartingBalances();
  const move = await moveToOpeningBalance(group);
  expect(move.movedMinor).toBe(50000);
  expect(await getAccountBalance('bank')).toBe(before);
  await undoMoveToOpeningBalance(move);
  expect(await getAccountBalance('bank')).toBe(before);
});

it('carries budgets from December into January and rolls what was left', async () => {
  await createBudget({
    categoryId: 'food',
    periodMonth: '2026-12',
    limitAmountMinor: 100000,
    rollover: true,
  });
  await spend(40000, '2026-12-10', 'lunch');
  await carryBudgetsForward('2026-12');
  at(2027, 1, 1);
  await carryBudgetsForward('2027-01');
  const [jan] = await listBudgetsForMonth('2027-01');
  expect([jan.budget.limitAmountMinor, jan.effectiveLimitMinor, jan.spentMinor]).toEqual([100000, 160000, 0]);
  expect(await listBudgetSuggestions('2027-01')).toMatchObject([{ categoryId: 'food', spentMinor: 40000 }]);
});

it('bulk delete and move across the year end leave balances and months as they should be', async () => {
  const a = await spend(10000, '2026-12-30');
  const b = await createTransaction({
    type: 'transfer',
    accountId: 'bank',
    toAccountId: 'save',
    amountMinor: 30000,
    date: '2026-12-30',
  });
  const moved = await moveEntriesToCategory([a.id, b.id], 'fun');
  expect([moved.changed, moved.skipped]).toEqual([1, { transfer: 1 }]);
  await undoBulkChange(moved.undo);
  await deleteEntries([a.id, b.id]);
  expect([await getAccountBalance('bank'), await getAccountBalance('save')]).toEqual([1000000, 500000]);
  expect(await listDeletedEntries()).toHaveLength(2);
  await restoreDeletedEntry(b.id);
  await restoreDeletedEntry(a.id);
  expect([await getAccountBalance('bank'), await getAccountBalance('save')]).toEqual([960000, 530000]);
});

it('skips, records and resumes a month-end rule over the year end', async () => {
  const rule = await createRecurringRule({
    type: 'expense',
    accountId: 'bank',
    categoryId: 'food',
    amountMinor: 5000,
    frequency: 'monthly',
    intervalCount: 1,
    nextRunDate: '2026-12-31',
    postingMode: 'confirm',
  });
  const next = async () => (await listRecurringRules())[0].nextRunDate;
  const skip = await changeNextOccurrence(rule.id, '2026-12-31', { kind: 'skip' });
  expect(await next()).toBe('2027-01-31');
  await undoOccurrenceChange(skip);
  expect(await next()).toBe('2026-12-31');
  const paid = await changeNextOccurrence(rule.id, '2026-12-31', {
    kind: 'confirm',
    date: '2026-12-30',
    amountMinor: 6000,
  });
  expect(await getAccountBalance('bank')).toBe(994000);
  await undoOccurrenceChange(paid);
  expect(await getAccountBalance('bank')).toBe(1000000);
  await setRecurringRuleActive(rule.id, false);
  await setRecurringRuleActive(rule.id, true, '2027-02-10');
  expect(await next()).toBe('2027-02-28');
  expect((await listRecurringRules())[0].anchorDay).toBe(31);
});

it('a wish keeps its purchase through a delete and a restore', async () => {
  await saveWish({
    name: 'Desk',
    price: 50000,
    reserved: 30000,
    account: 'save',
    category: 'food',
    priority: 'high',
    url: '',
    note: '',
    target: null,
  });
  await buyWish((await listWishes())[0], {
    account: 'bank',
    category: 'food',
    amount: 45000,
    date: '2026-12-30',
    transfer: true,
  });
  expect([await getAccountBalance('bank'), await getAccountBalance('save')]).toEqual([985000, 470000]);
  const [wish] = await listWishes();
  expect(wish.actual).toBe(45000);
  await deleteTransaction(wish.purchase!);
  expect((await listWishes())[0]).toMatchObject({ purchase: wish.purchase, actual: null });
  await restoreDeletedEntry(wish.purchase!);
  expect((await listWishes())[0]).toMatchObject({ purchase: wish.purchase, actual: 45000, paidFrom: 'Bank' });
});

it('exports the figures Reports shows, archived categories and refunds included', async () => {
  await spend(90000, '2026-12-05', 'lunch');
  await spend(10000, '2026-12-06', 'fun');
  await createTransaction({
    type: 'income',
    accountId: 'bank',
    categoryId: 'lunch',
    amountMinor: 20000,
    date: '2026-12-07',
    isRefund: true,
  });
  await createTransaction({
    type: 'income',
    accountId: 'bank',
    categoryId: 'pay',
    amountMinor: 300000,
    date: '2026-12-01',
  });
  await archiveCategory('food');
  await expect(deleteCategory('food')).rejects.toThrow('2 entries');
  const period = { kind: 'month', year: 2026, month: 12 } as const;
  const input = await loadReportInput(period);
  const report = computeReport({ ...input, period, today: '2026-12-30' });
  const summary = await getPeriodSummary({ start: '2026-12-01', end: '2026-12-31' });
  expect([report.incomeMinor, report.spentMinor]).toEqual([300000, 80000]);
  expect([summary.incomeMinor, summary.expenseMinor]).toEqual([300000, 80000]);
  const wb = buildExportWorkbook(input, period);
  expect([wb.Sheets.Summary.A5.v, wb.Sheets.Summary.C5.v]).toEqual([3000, 800]);
  expect(report.spendByCategory.map((c) => [c.name, c.totalMinor])).toEqual([
    ['Food', 70000],
    ['Fun', 10000],
  ]);
  expect([wb.Sheets.Categories.D2.v, wb.Sheets.Categories.D3.v]).toEqual([700, 100]);
});

it('settling with a friend, deleting that and undoing it moves both the balance and the cash', async () => {
  const friend = await createPerson({ name: 'Ravi' });
  await mockDb.runAsync(
    "INSERT INTO categories (id,name,kind,is_system) VALUES ('fo','Friends & Family','expense',1),('fi','Friends & Family','income',1)"
  );
  const shared = { personId: friend.id, accountId: 'bank', amountMinor: 25000 };
  await recordMoneyGivenToPerson({ ...shared, categoryId: 'fo', date: '2026-12-28' });
  await recordMoneyReceivedFromPerson({ ...shared, categoryId: 'fi', date: '2026-12-30' });
  const figures = async () => [(await listPeople())[0].balanceMinor, await getAccountBalance('bank')];
  expect(await figures()).toEqual([0, 1000000]);
  const settled = await mockDb.getFirstAsync<{ id: string; transaction_id: string }>(
    "SELECT id, transaction_id FROM person_ledger_entries WHERE date = '2026-12-30'"
  );
  // Linked, so neither Activity's delete nor a bulk one may take the cash away alone.
  await expect(deleteTransaction(settled!.transaction_id)).rejects.toThrow('linked');
  expect((await deleteEntries([settled!.transaction_id])).skipped).toEqual({ person: 1 });
  const undo = await deleteLedgerEntry(settled!.id);
  expect(await figures()).toEqual([25000, 975000]);
  await restoreLedgerEntry(undo);
  expect(await figures()).toEqual([0, 1000000]);
});

it('a goal takes money in and out, never below zero', async () => {
  const goal = await createSavingsGoal({
    name: 'Trip',
    targetAmountMinor: 100000,
    targetDate: null,
    linkedAccountId: null,
  });
  await contributeToGoal(goal.id, 60000);
  await contributeToGoal(goal.id, -20000);
  await expect(contributeToGoal(goal.id, -40001)).rejects.toThrow('Withdraw no more');
  expect((await listSavingsGoals())[0].currentAmountMinor).toBe(40000);
});
