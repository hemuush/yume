/** A ledger made only through the app's own writers, using every feature, comes back column for column. */
import { createRealDataTestDb, type AsyncDb } from '@/test-support/realDataTestDb';
let mockDb: AsyncDb = createRealDataTestDb();
jest.mock('expo-sqlite', () => ({ openDatabaseAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ Paths: {}, Directory: class {}, File: class {} }));
jest.mock('@/db/client', () => ({ ...jest.requireActual('@/db/client'), getDb: async () => mockDb }));
jest.mock('@/lib/notifications', () => ({ rebuildNotifications: async () => {} }));
import { runMigrations } from '@/db/client';
import { CREATE_TABLES_SQL } from '@/db/schema';
import { archiveAccount, createAccount, updateAccount } from '@/db/accounts';
import { createTransaction, deleteTransaction, setDayOrder } from '@/db/transactions';
import { saveSplit } from '@/db/splits';
import { closeExpectedRefund, expectRefund, receiveRefund } from '@/db/refundTracking';
import { createLoan } from '@/db/loanRecords';
import { applyPrepayment, applyRateChange, payInstallment } from '@/db/loanPayments';
import { archiveSavingsGoal, contributeToGoal, createSavingsGoal } from '@/db/savingsGoals';
import { buyWish, changeWishState, listWishes, orderWishes, saveWish } from '@/db/wishlist';
import { prepareAnnualBill } from '@/db/annualBills';
import { addValuation } from '@/db/valuations';
import { setActualBalance } from '@/db/balanceCorrections';
import { createRecurringRule, setRecurringRuleActive } from '@/db/recurring';
import { changeNextOccurrence } from '@/db/recurringOccurrence';
import { createPerson, addLedgerEntry, recordMoneyGivenToPerson } from '@/db/people';
import { createBudget } from '@/db/budgets';
import { buildBackupSnapshot, restoreFromSnapshot } from './backup';
import { MAX_AMOUNT_MINOR } from './amountLimits';
import { addDaysToIsoDate, addMonthsToIsoDate, toLocalIsoDate } from './date';

const freshDb = async () => {
  const db = createRealDataTestDb();
  await db.execAsync(CREATE_TABLES_SQL);
  await runMigrations(db);
  return db;
};
const today = toLocalIsoDate(new Date());
const wish = {
  name: 'Camera',
  price: 500000,
  target: addMonthsToIsoDate(today, 4),
  reminder: addDaysToIsoDate(today, 9),
  category: 'food',
  priority: 'high' as const,
  note: 'Black ✨',
  url: 'https://example.com/camera?x=1',
  reserved: 1000,
};

it('restores everything the app can create, on an empty phone', async () => {
  mockDb = await freshDb();
  await mockDb.execAsync(`
    INSERT INTO categories (id, name, kind, icon, is_sensitive) VALUES ('food','Food','expense','🍜',0), ('private','Doctor','expense','hospital-box',1);
    INSERT INTO categories (id, name, kind, parent_id, archived) VALUES ('sub','Snacks','expense','food',0), ('old','Old','expense',NULL,1);
    INSERT INTO categories (id, name, kind) VALUES ('pay','Salary','income');
    INSERT INTO categories (id, name, kind, icon, is_system) VALUES ('ffi','Friends & Family','income','account-heart',1), ('ffe','Friends & Family','expense','account-heart',1);
    INSERT INTO settings (key, value) VALUES ('app_lock_enabled','1'), ('hide_widget_values','1');`);
  const make = (over: object) =>
    createAccount({ name: 'A', type: 'bank', openingBalanceMinor: 90000000, ...over } as never);
  const bank = (await make({ name: 'Bank' })).id;
  const savings = (await make({ name: 'Savings', type: 'savings' })).id;
  const closed = (await make({ name: 'Closed' })).id;
  await make({ name: 'Dollars', currency: 'USD' });
  await make({
    name: 'Card',
    type: 'credit_card',
    openingBalanceMinor: -5000,
    creditLimitMinor: 10000000,
    statementDay: 31,
    dueDay: 5,
    minDueBp: 500,
    minDueFloorMinor: 20000,
  });
  const fund = (
    await make({
      name: 'Fund',
      type: 'savings',
      tracked: true,
      investmentKind: 'mutual_fund',
      fundingAccountId: bank,
      units: 12.3456,
      maturityDate: '2031-02-28',
      investedSince: '2020-02-29',
      interestRateAnnualBp: 710,
    })
  ).id;
  await addValuation(fund, { date: today, valueMinor: 91234567, units: 12.75 });
  await setActualBalance(bank, 123456);
  const spend = (over: object = {}) =>
    createTransaction({
      type: 'expense',
      accountId: bank,
      categoryId: 'food',
      amountMinor: 100000,
      date: today,
      ...over,
    });
  const a = await spend({ note: '“quotes” \n ₹', paymentMode: 'upi' });
  const b = await spend({ categoryId: 'private' });
  await spend({ date: addMonthsToIsoDate(today, 14) });
  await spend({ accountId: closed, date: '2016-02-29' });
  await setDayOrder(today, [b.id, a.id]);
  await createTransaction({
    type: 'transfer',
    accountId: bank,
    toAccountId: fund,
    amountMinor: 7000,
    date: today,
  });
  await saveSplit({
    accountId: bank,
    date: today,
    parts: [
      { categoryId: 'food', amountMinor: 100 },
      { categoryId: 'sub', amountMinor: 250 },
    ],
  } as never);
  await expectRefund(a.id, 60000, addDaysToIsoDate(today, 5));
  await receiveRefund(a.id, { amountMinor: 20000, date: today, accountId: bank });
  await closeExpectedRefund(a.id);
  await expectRefund(b.id, 100000, null);

  const running = await createLoan({
    direction: 'borrowed',
    counterparty: 'Bank',
    principalMinor: 12000000,
    interestRateAnnualBp: 912,
    tenureMonths: 24,
    startDate: addMonthsToIsoDate(today, -6),
    emiStartDate: addMonthsToIsoDate(today, -5),
    alreadyPaidInstallments: 5,
    rateType: 'floating',
    assetLabel: 'Scooter',
    assetValueMinor: 9000000,
    linkedAccountId: bank,
  });
  const person = await createPerson({ name: 'Asha', notes: 'n' });
  await createLoan({
    direction: 'lent',
    counterparty: 'Asha',
    principalMinor: 600000,
    interestRateAnnualBp: 0,
    tenureMonths: 6,
    startDate: '2025-01-31',
    personId: person.id,
    disbursement: { accountId: bank, categoryId: 'food', feeAmountMinor: 100, feeCategoryId: 'food' },
  });
  const next = await mockDb.getFirstAsync<{ id: string }>(
    "SELECT id FROM loan_payments WHERE loan_id = ? AND status = 'pending' ORDER BY installment_number LIMIT 1",
    [running.id]
  );
  await payInstallment(next!.id, { accountId: bank, categoryId: 'food', paidDate: today });
  await applyPrepayment(running.id, {
    amountMinor: 1000000,
    accountId: bank,
    categoryId: 'food',
    date: today,
    chargeAmountMinor: 500,
  });
  await applyRateChange(running.id, { newAnnualRateBp: 1000, effectiveDate: today, mode: 'keepEmi' });
  await recordMoneyGivenToPerson({
    personId: person.id,
    accountId: bank,
    categoryId: 'food',
    amountMinor: 900,
    date: today,
  });
  await addLedgerEntry({ personId: person.id, amountMinor: -300, date: today });

  const goal = (over: object) =>
    createSavingsGoal({
      name: 'Goa trip',
      targetAmountMinor: 500000,
      targetDate: addMonthsToIsoDate(today, 3),
      linkedAccountId: null,
      ...over,
    });
  await contributeToGoal((await goal({ noteToSelf: 'Go!' })).id, 700000);
  await goal({ linkedAccountId: savings, tracksAccount: true });
  const reserve = await goal({ linkedAccountId: savings, reservesAccount: true });
  await contributeToGoal(reserve.id, 2000);
  await archiveSavingsGoal(reserve.id);
  for (const name of ['One', 'Two', 'Three', 'Four']) await saveWish({ ...wish, name, account: savings });
  const named = async (name: string) => (await listWishes()).find((w) => w.name === name)!;
  await saveWish({ ...wish, name: 'Two', price: 400000, account: savings }, await named('Two'));
  await buyWish(await named('One'), {
    account: bank,
    category: 'food',
    amount: 500000,
    date: today,
    transfer: true,
  });
  await buyWish(await named('Four'), {
    account: bank,
    category: 'food',
    amount: 450000,
    date: today,
    transfer: false,
  });
  // A bought wish keeps pointing at its entry after that entry is deleted, for Undo.
  await deleteTransaction((await named('Four')).purchase!);
  await orderWishes([await named('Three'), await named('Two')]);
  await changeWishState(await named('Three'), 'remove');

  const rule = (over: object = {}) =>
    createRecurringRule({
      type: 'expense',
      accountId: bank,
      categoryId: 'food',
      amountMinor: 240000,
      frequency: 'monthly',
      intervalCount: 1,
      nextRunDate: '2027-01-31',
      note: 'Rent',
      ...over,
    } as never);
  const bill = await rule({ frequency: 'yearly', postingMode: 'confirm', endDate: '2032-01-31' });
  await prepareAnnualBill(bill.id, { accountId: savings });
  const oneOff = await rule();
  await changeNextOccurrence(oneOff.id, '2027-01-31', {
    kind: 'change',
    amountMinor: 999,
    date: '2027-02-03',
  });
  const paused = await rule({ accountId: closed });
  await setRecurringRuleActive(paused.id, false);
  await archiveAccount(closed);
  await createBudget({ categoryId: 'food', limitAmountMinor: 90000, rollover: true } as never);
  await updateAccount(bank, { name: 'Main bank', type: 'bank', openingBalanceMinor: 90000001 } as never);

  const before = await buildBackupSnapshot();
  for (const [table, rows] of Object.entries(before.tables))
    expect([table, rows.length > 0]).toEqual([table, true]);
  mockDb = await freshDb();
  const result = await restoreFromSnapshot(JSON.parse(JSON.stringify(before)));
  expect(result).toEqual({ skippedColumns: [], emptiedTables: [] });
  expect((await buildBackupSnapshot()).tables).toEqual(before.tables);

  // The next launch runs the start-up repairs on it, which only give a savings goal without an icon and colour its own.
  await runMigrations(mockDb);
  const repaired = (await buildBackupSnapshot()).tables;
  const wishIds = new Set(before.tables.wishlist_items.map((w) => w.goal_id));
  const look = { icon: expect.any(String), color: expect.any(String) };
  expect(repaired).toEqual({
    ...before.tables,
    savings_goals: before.tables.savings_goals.map((g) =>
      (g.icon && g.color) || wishIds.has(g.id) ? g : { ...g, ...look }
    ),
  });

  // Every stored table is in the backup, apart from Recently deleted (kept off backups on purpose).
  const stored = await mockDb.getAllAsync<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table'"
  );
  expect(Object.keys(before.tables).sort()).toEqual(
    stored
      .map((t) => t.name)
      .filter((n) => n !== 'deleted_entries' && !n.startsWith('sqlite_'))
      .sort()
  );
});

it('restores amounts the app works out itself, even past the most one entry can be', async () => {
  mockDb = await freshDb();
  const savings = (
    await createAccount({ name: 'Savings', type: 'savings', openingBalanceMinor: MAX_AMOUNT_MINOR })
  ).id;
  const bank = (await createAccount({ name: 'Bank', type: 'bank', openingBalanceMinor: MAX_AMOUNT_MINOR }))
    .id;
  await createTransaction({
    type: 'transfer',
    accountId: bank,
    toAccountId: savings,
    amountMinor: MAX_AMOUNT_MINOR,
    date: today,
  });
  const goal = await createSavingsGoal({
    name: 'Big',
    targetAmountMinor: MAX_AMOUNT_MINOR,
    targetDate: null,
    linkedAccountId: savings,
    reservesAccount: true,
  });
  await contributeToGoal(goal.id, MAX_AMOUNT_MINOR);
  await contributeToGoal(goal.id, MAX_AMOUNT_MINOR);
  await archiveSavingsGoal(goal.id, true);
  const kept = await createSavingsGoal({
    name: 'Kept',
    targetAmountMinor: 100,
    targetDate: null,
    linkedAccountId: savings,
    reservesAccount: true,
  });
  await contributeToGoal(kept.id, MAX_AMOUNT_MINOR);
  await contributeToGoal(kept.id, MAX_AMOUNT_MINOR);
  // One instalment is the whole loan plus its interest.
  await createLoan({
    direction: 'borrowed',
    counterparty: 'Bank',
    principalMinor: MAX_AMOUNT_MINOR,
    interestRateAnnualBp: 1200,
    tenureMonths: 1,
    startDate: today,
  });
  const before = await buildBackupSnapshot();
  mockDb = await freshDb();
  await restoreFromSnapshot(JSON.parse(JSON.stringify(before)));
  expect((await buildBackupSnapshot()).tables).toEqual(before.tables);
});

it('restores a recorded EMI that is more than the most one entry can be', async () => {
  mockDb = await freshDb();
  const bank = (await createAccount({ name: 'Bank', type: 'bank', openingBalanceMinor: 0 })).id;
  await mockDb.runAsync("INSERT INTO categories (id, name, kind) VALUES ('emi', 'Loan payment', 'expense')");
  await createLoan({
    direction: 'borrowed',
    counterparty: 'Bank',
    principalMinor: MAX_AMOUNT_MINOR,
    interestRateAnnualBp: 1200,
    tenureMonths: 1,
    startDate: today,
  });
  const emi = await mockDb.getFirstAsync<{ id: string }>('SELECT id FROM loan_payments');
  await payInstallment(emi!.id, { accountId: bank, categoryId: 'emi', paidDate: today });
  const before = await buildBackupSnapshot();
  expect(before.tables.transactions[0].amount_minor).toBeGreaterThan(MAX_AMOUNT_MINOR);
  mockDb = await freshDb();
  await restoreFromSnapshot(JSON.parse(JSON.stringify(before)));
  expect((await buildBackupSnapshot()).tables).toEqual(before.tables);
});
