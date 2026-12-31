/**
 * "Set actual balance": the difference is one dated correction. It moves the balance from that day on and nothing else:
 * not spending, not income, not an earlier month. It can be taken off again, and backups carry it.
 */
import { createRealDataTestDb } from '@/test-support/realDataTestDb';

const mockTestDb = createRealDataTestDb();
jest.mock('@/db/client', () => ({ getDb: async () => mockTestDb }));
jest.mock('@/lib/notifications', () => ({ rebuildNotifications: async () => true }));

import { CREATE_TABLES_SQL } from '@/db/schema';
import {
  getLaterEntriesMinor,
  listBalanceCorrections,
  removeBalanceCorrection,
  restoreBalanceCorrection,
  setActualBalance,
} from '@/db/balanceCorrections';
import { getCardCycle } from '@/db/cardCycles';
import { listCardBillsDue } from '@/db/notificationData';
import {
  createAccount,
  createCategory,
  createTransaction,
  archiveAccount,
  deleteAccount,
  getAccountBalance,
  accountHasRecords,
  listAccounts,
  updateAccount,
} from '@/db/ledger';
import { listInvestmentHistory } from '@/db/investmentHistory';
import { getCarryInMinor, getNetWorthTrend, getPeriodSummary } from '@/db/reports';
import { setDefaultCurrency } from '@/db/settings';
import { addValuation } from '@/db/valuations';
import { buildBackupSnapshot, restoreFromSnapshot } from '@/lib/backup';
import { addMonthsToIsoDate, toLocalIsoDate } from '@/lib/date';
import { buildPortfolio, buildSeries } from '@/lib/portfolio';

const today = toLocalIsoDate(new Date());
let bank: string;

beforeAll(async () => {
  await mockTestDb.execAsync(CREATE_TABLES_SQL);
  await setDefaultCurrency('INR');
});
beforeEach(async () => {
  for (const table of ['balance_corrections', 'transactions', 'categories', 'accounts'])
    await mockTestDb.runAsync(`DELETE FROM ${table}`);
  bank = (await createAccount({ name: 'Bank', type: 'bank', openingBalanceMinor: 1_000_000 })).id;
  const food = (await createCategory({ name: 'Food', kind: 'expense' })).id;
  for (const date of [today, addMonthsToIsoDate(today, -2)])
    await createTransaction({
      type: 'expense',
      accountId: bank,
      categoryId: food,
      amountMinor: 10_000,
      date,
    });
});
const listed = async (id: string) => (await listAccounts()).find((a) => a.id === id)?.currentBalanceMinor;

it('leaves an entry dated later out of the difference, so its day does not put the balance wrong', async () => {
  const rent = (await createCategory({ name: 'Rent', kind: 'expense' })).id;
  const nextMonth = addMonthsToIsoDate(today, 1);
  await createTransaction({
    type: 'expense',
    accountId: bank,
    categoryId: rent,
    amountMinor: 200_000,
    date: nextMonth,
  });
  // The rent to come is in neither balance; the bank holds 10,000 more than the entries say today.
  expect(await getLaterEntriesMinor(bank)).toBe(-200_000);
  expect((await setActualBalance(bank, 990_000)).amountMinor).toBe(10_000);
  expect(await listed(bank)).toBe(990_000);
  expect(await getAccountBalance(bank)).toBe(990_000);
  await expect(setActualBalance(bank, 990_000)).rejects.toThrow('That is the balance it has now');
  // On the rent's day nothing more is needed.
  expect(await getLaterEntriesMinor(bank, nextMonth)).toBe(0);
});

it('moves the balance, not spending, income, what is carried over or an earlier month', async () => {
  const range = { start: `${today.slice(0, 7)}-01`, end: today };
  const spent = await getPeriodSummary(range);
  const carried = await getCarryInMinor(range.start);
  const worth = await getNetWorthTrend(4);
  const correction = await setActualBalance(bank, 955_300);
  expect(correction).toMatchObject({ date: today, amountMinor: -24_700 });
  expect(await getAccountBalance(bank)).toBe(955_300);
  expect(await listed(bank)).toBe(955_300);
  expect(await getPeriodSummary(range)).toEqual(spent);
  expect(await getCarryInMinor(range.start)).toBe(carried);
  const now = await getNetWorthTrend(4);
  expect(now.slice(0, 3)).toEqual(worth.slice(0, 3));
  expect(now[3].netWorthMinor - worth[3].netWorthMinor).toBe(-24_700);

  const removed = await removeBalanceCorrection(correction.id);
  expect(await listed(bank)).toBe(980_000);
  await restoreBalanceCorrection(removed);
  expect(await listBalanceCorrections(bank)).toEqual([correction]);
});

it('says so when nothing differs, and leaves investments to Update value', async () => {
  await expect(setActualBalance(bank, 980_000)).rejects.toThrow('the balance it has now');
  await expect(setActualBalance(bank, NaN)).rejects.toThrow('valid balance');
  const fund = await createAccount({ name: 'Fund', type: 'savings', tracked: true });
  await expect(setActualBalance(fund.id, 5)).rejects.toThrow('Update value');
});

it('counts owing less on a card as paid off its bill', async () => {
  const card = await createAccount({
    name: 'Card',
    type: 'credit_card',
    openingBalanceMinor: -500_000,
    statementDay: Number(today.slice(8)) > 1 ? 1 : 2,
    dueDay: 20,
  });
  await setActualBalance(card.id, -200_000);
  expect((await getCardCycle(card, today))?.leftToPayMinor).toBe(200_000);
});

it('travels in backups, and an older backup without it still restores', async () => {
  await setActualBalance(bank, 1);
  const snapshot = JSON.parse(JSON.stringify(await buildBackupSnapshot()));
  await restoreFromSnapshot(snapshot);
  expect(await getAccountBalance(bank)).toBe(1);
  delete snapshot.tables.balance_corrections;
  delete snapshot.tables.loan_changes;
  snapshot.formatVersion = 7;
  await restoreFromSnapshot(snapshot);
  expect(await getAccountBalance(bank)).toBe(980_000);
});

it('keeps an account whose balance was corrected from being deleted', async () => {
  const spare = await createAccount({ name: 'Spare', type: 'wallet' });
  const { id } = await setActualBalance(spare.id, 100);
  await expect(deleteAccount(spare.id)).rejects.toThrow('corrected');
  await removeBalanceCorrection(id);
  await deleteAccount(spare.id);
});

it('says how much was corrected in all beside the balance, and nothing once it adds up to none', async () => {
  const corrected = async () => (await listAccounts()).find((a) => a.id === bank)?.correctedMinor;
  expect(await corrected()).toBeUndefined();
  await setActualBalance(bank, 980_100);
  await setActualBalance(bank, 979_700);
  expect(await corrected()).toBe(-300);
  await setActualBalance(bank, 980_000);
  expect(await corrected()).toBeUndefined();
});

it('expects no more bills on a card said to be paid off, and expects them on one said to owe', async () => {
  const card = await createAccount({
    name: 'Card',
    type: 'credit_card',
    openingBalanceMinor: -500_000,
    statementDay: 1,
    dueDay: 20,
  });
  const due = async () => (await listCardBillsDue(today)).filter((item) => item.id === card.id);
  expect((await due()).some((item) => item.amountMinor === undefined)).toBe(true);
  await setActualBalance(card.id, 0);
  expect(await due()).toEqual([]);
  await setActualBalance(card.id, -100);
  expect((await due()).length).toBeGreaterThan(0);
});

it('leaves net worth with its account when that is archived', async () => {
  const spare = await createAccount({ name: 'Spare', type: 'cash' });
  const before = (await getNetWorthTrend(2))[1].netWorthMinor;
  await setActualBalance(spare.id, 5_000);
  expect((await getNetWorthTrend(2))[1].netWorthMinor).toBe(before + 5_000);
  await archiveAccount(spare.id);
  expect((await getNetWorthTrend(2))[1].netWorthMinor).toBe(before);
});

it('counts a balance set before the account became an investment as money put in, the same on every screen', async () => {
  const fund = await createAccount({ name: 'PPF', type: 'savings', openingBalanceMinor: 10_000_000 });
  await setActualBalance(fund.id, 12_000_000);
  await updateAccount(fund.id, {
    name: 'PPF',
    type: 'savings',
    openingBalanceMinor: 10_000_000,
    tracked: true,
  });
  const figures = async () => {
    const portfolio = buildPortfolio(await listAccounts(), 'INR', today);
    const last = buildSeries(portfolio, await listInvestmentHistory(), today).at(-1);
    return {
      worth: portfolio.valueMinor,
      chartWorth: last?.valueMinor,
      putIn: portfolio.investedMinor,
      chartPutIn: last?.putInMinor,
      gain: portfolio.gainMinor,
    };
  };
  expect(await figures()).toEqual({
    worth: 12_000_000,
    chartWorth: 12_000_000,
    putIn: 12_000_000,
    chartPutIn: 12_000_000,
    gain: null,
  });
  const update = await addValuation(fund.id, { date: today, valueMinor: 12_100_000 });
  expect(update.gainMinor).toBe(100_000);
  expect(await figures()).toEqual({
    worth: 12_100_000,
    chartWorth: 12_100_000,
    putIn: 12_000_000,
    chartPutIn: 12_000_000,
    gain: 100_000,
  });
});

it('knows an account with no entries still has records that keep it from being deleted', async () => {
  const spare = await createAccount({ name: 'Spare', type: 'wallet' });
  expect(await accountHasRecords(spare.id)).toBe(false);
  // Corrected, and corrected back: nothing to show beside the balance, but still a record.
  await setActualBalance(spare.id, 100);
  await setActualBalance(spare.id, 0);
  expect(await accountHasRecords(spare.id)).toBe(true);
  const fund = await createAccount({ name: 'Fund', type: 'savings', tracked: true });
  await addValuation(fund.id, { date: today, valueMinor: 5 });
  expect(await accountHasRecords(fund.id)).toBe(true);
});
