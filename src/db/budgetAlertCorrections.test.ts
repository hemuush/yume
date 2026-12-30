/** Budget alerts after a correction: a mistyped amount never uses up the month's alert, and an edit upward sets one off. */
import { createRealDataTestDb } from '@/test-support/realDataTestDb';

let mockDb = createRealDataTestDb();
jest.mock('@/db/client', () => ({ getDb: async () => mockDb }));
jest.mock('@/lib/notifications', () => ({ rebuildNotifications: async () => true }));

import { CREATE_TABLES_SQL } from '@/db/schema';
import {
  createAccount,
  createCategory,
  createTransaction,
  deleteTransaction,
  restoreTransaction,
  updateTransaction,
} from '@/db/ledger';
import { createBudget, listBudgetsForMonth, updateBudget } from '@/db/budgets';
import { moveEntriesToCategory, undoBulkChange } from '@/db/bulkEntries';
import {
  createPerson,
  deleteLedgerEntry,
  getPersonLedger,
  recordMoneyGivenToPerson,
  restoreLedgerEntry,
  undoLedgerEntryEdit,
  undoPersonTransaction,
  updateLedgerEntry,
} from '@/db/people';
import { createRecurringRule } from '@/db/recurring';
import { changeNextOccurrence, undoOccurrenceChange } from '@/db/recurringOccurrence';
import { resolveQueuedSpendAlerts } from '@/db/queuedSpendAlerts';
import { restoreDeletedEntry } from '@/db/recentlyDeleted';
import {
  addBudgetNudgesSent,
  addSpendSpikeSent,
  getAlertQueue,
  getBudgetNudgesSent,
  getSpendSpikesSent,
  removeBudgetNudgesSent,
  removeSpendSpikesSent,
  resetSettingsCache,
  setAlertQueue,
} from '@/db/settings';
import { deleteSplit, restoreSplit, saveSplit } from '@/db/splits';
import { toLocalIsoDate } from '@/lib/date';

const today = toLocalIsoDate(new Date());
let bank: string;
let food: string;
let snacks: string;

beforeEach(async () => {
  mockDb = createRealDataTestDb();
  resetSettingsCache();
  await mockDb.execAsync(CREATE_TABLES_SQL);
  bank = (await createAccount({ name: 'Bank', type: 'bank' })).id;
  food = (await createCategory({ name: 'Food', kind: 'expense' })).id;
  snacks = (await createCategory({ name: 'Snacks', kind: 'expense', parentId: food })).id;
  await createBudget({ categoryId: food, limitAmountMinor: 1000000, rollover: false });
});

const entry = (amountMinor: number, categoryId = food) => ({
  type: 'expense' as const,
  accountId: bank,
  categoryId,
  amountMinor,
  date: today,
});
const spend = (amountMinor: number, categoryId = food) => createTransaction(entry(amountMinor, categoryId));
const budgetAlerts = async () =>
  (await getAlertQueue()).flatMap((a) => (a.source?.kind === 'budget' ? [a.title] : []));
/** The waiting alerts went out: their time is past. */
const show = async () =>
  setAlertQueue(
    (await getAlertQueue()).map((a) => ({ ...a, scheduledFor: new Date(Date.now() - 1000).toISOString() }))
  );

it('says it again when it is true, after a mistyped amount was corrected before the alert went out', async () => {
  const slip = await spend(2000000);
  expect(await budgetAlerts()).toEqual(['Food is ₹10,000 over budget']);
  await updateTransaction(slip.id, entry(200000));
  expect(await budgetAlerts()).toEqual([]);
  expect(await getBudgetNudgesSent()).toEqual([]);
  await spend(650000);
  expect(await budgetAlerts()).toEqual(['Food: ₹1,500 left in your budget']);
  await spend(250000);
  expect(await budgetAlerts()).toContain('Food is ₹1,000 over budget');
});

it('says it again after the correction even when the wrong alert was shown', async () => {
  const slip = await spend(2000000);
  await show();
  await setAlertQueue([]);
  await updateTransaction(slip.id, entry(200000));
  await spend(900000);
  expect(await budgetAlerts()).toEqual(['Food is ₹1,000 over budget']);
});

it('checks an entry that is edited upward or moved into the category, not one whose note changed', async () => {
  const small = await spend(100000);
  await updateTransaction(small.id, entry(1500000));
  expect(await budgetAlerts()).toEqual(['Food is ₹5,000 over budget']);
  await setAlertQueue([]);
  await updateTransaction(small.id, { ...entry(1500000), note: 'Party' });
  expect(await budgetAlerts()).toEqual([]);
});

it('checks a restored entry, without repeating what was already shown for it', async () => {
  const big = await spend(1100000);
  await setAlertQueue([]);
  const undo = await deleteTransaction(big.id);
  expect(await getBudgetNudgesSent()).toEqual([]);
  await restoreTransaction(undo);
  expect(await budgetAlerts()).toEqual([]);
  // Put back later from Recently deleted, it counts as new.
  await deleteTransaction(big.id);
  await restoreDeletedEntry(big.id);
  expect(await budgetAlerts()).toEqual(['Food is ₹1,000 over budget']);
});

it('checks both the subcategory’s own budget and its parent’s', async () => {
  await createBudget({ categoryId: snacks, limitAmountMinor: 5000000, rollover: false });
  await spend(1200000, snacks);
  expect(await budgetAlerts()).toEqual(['Food is ₹2,000 over budget']);
  await spend(4000000, snacks);
  expect((await budgetAlerts()).sort()).toEqual([
    'Food is ₹2,000 over budget',
    'Snacks is ₹2,000 over budget',
  ]);
});

it('keeps an alert counted when it is only hidden, or the budget went from close to over', async () => {
  await spend(850000);
  const [near] = await getAlertQueue();
  await spend(300000);
  expect(await resolveQueuedSpendAlerts([near])).toEqual([]);
  expect(await getBudgetNudgesSent()).toHaveLength(2);
});

it('still knows after a restart which alerts were taken back', async () => {
  await addBudgetNudgesSent(['b1:2026-11:near', 'b1:2026-11:over', 'b2:2026-11:near']);
  expect(await removeBudgetNudgesSent(['b1:2026-11:over', 'never:sent'])).toEqual(['b1:2026-11:over']);
  resetSettingsCache();
  expect(await getBudgetNudgesSent()).toEqual(['b1:2026-11:near', 'b2:2026-11:near']);
  const month = today.slice(0, 7);
  for (const category of ['food', 'shop']) await addSpendSpikeSent(`${category}:${month}`);
  await removeSpendSpikesSent([`food:${month}`]);
  expect(await getSpendSpikesSent()).toEqual([`shop:${month}`]);
  resetSettingsCache();
  expect(await getSpendSpikesSent()).toEqual([`shop:${month}`]);
});

describe('a spending jump that was a mistake', () => {
  const waiting = (scheduledFor?: string) => ({
    id: 'jump',
    queuedAt: new Date().toISOString(),
    title: 'Food is up',
    body: '',
    extra: '',
    route: '/reports' as const,
    source: { kind: 'spike' as const, categoryId: food, periodMonth: today.slice(0, 7) },
    ...(scheduledFor && { scheduledFor }),
  });
  const key = () => `${food}:${today.slice(0, 7)}`;

  it('can be said again when its alert had not gone out', async () => {
    await addSpendSpikeSent(key());
    expect(await resolveQueuedSpendAlerts([waiting()])).toEqual([]);
    expect(await getSpendSpikesSent()).toEqual([]);
  });

  it('is not said twice in a month once it was shown', async () => {
    await addSpendSpikeSent(key());
    const shownAt = new Date(Date.now() - 1000).toISOString();
    expect(await resolveQueuedSpendAlerts([waiting(shownAt)])).toEqual([]);
    expect(await getSpendSpikesSent()).toEqual([key()]);
  });
});

it('says it again after a split that went over is lowered, or deleted, and not on undo of the delete', async () => {
  const save = (splitId: string | null, minor: number) =>
    saveSplit({
      splitId,
      accountId: bank,
      date: today,
      parts: [
        { categoryId: food, amountMinor: minor },
        { categoryId: snacks, amountMinor: 100 },
      ],
    });
  const splitId = await save(null, 1200000);
  expect(await getBudgetNudgesSent()).toHaveLength(2);
  await show();
  await setAlertQueue([]);
  await save(splitId, 1000);
  expect(await getBudgetNudgesSent()).toEqual([]);
  await save(splitId, 1200000);
  await show();
  await setAlertQueue([]);
  const gone = await deleteSplit(splitId);
  expect(await getBudgetNudgesSent()).toEqual([]);
  await restoreSplit(gone);
  expect(await budgetAlerts()).toEqual([]);
  expect(await getBudgetNudgesSent()).toHaveLength(2);
});

it('says it again after entries moved into the category together are moved back', async () => {
  const other = (await createCategory({ name: 'Other', kind: 'expense' })).id;
  const [a, b] = [await spend(600000, other), await spend(600000, other)];
  const { undo } = await moveEntriesToCategory([a.id, b.id], food);
  expect(await budgetAlerts()).toEqual(['Food is ₹2,000 over budget']);
  await show();
  await setAlertQueue([]);
  await undoBulkChange(undo);
  expect(await getBudgetNudgesSent()).toEqual([]);
});

it('says it again after money given to a friend is undone from Activity', async () => {
  const person = await createPerson({ name: 'Asha' });
  await recordMoneyGivenToPerson({
    personId: person.id,
    accountId: bank,
    categoryId: food,
    amountMinor: 1100000,
    date: today,
  });
  await show();
  await setAlertQueue([]);
  const [given] = await getPersonLedger(person.id);
  await undoPersonTransaction(given.transactionId!);
  expect(await getBudgetNudgesSent()).toEqual([]);
});

it('says it again after a scheduled payment that was recorded is undone', async () => {
  const { id } = await createRecurringRule({
    type: 'expense',
    accountId: bank,
    categoryId: food,
    amountMinor: 1200000,
    frequency: 'monthly',
    intervalCount: 1,
    nextRunDate: today,
  });
  const undo = await changeNextOccurrence(id, today, { kind: 'confirm', date: today, amountMinor: 1200000 });
  expect(await budgetAlerts()).toEqual(['Food is ₹2,000 over budget']);
  await show();
  await setAlertQueue([]);
  await undoOccurrenceChange(undo);
  expect(await getBudgetNudgesSent()).toEqual([]);
  await spend(1100000);
  expect(await budgetAlerts()).toEqual(['Food is ₹1,000 over budget']);
});

it('follows a Friends & family entry edited up to the limit, and back', async () => {
  const person = await createPerson({ name: 'Asha' });
  await recordMoneyGivenToPerson({
    personId: person.id,
    accountId: bank,
    categoryId: food,
    amountMinor: 100000,
    date: today,
  });
  const [entryNow] = await getPersonLedger(person.id);
  const edit = await updateLedgerEntry(entryNow.id, { amountMinor: 1100000, date: today, note: '' });
  expect(await budgetAlerts()).toEqual(['Food is ₹1,000 over budget']);
  await show();
  await setAlertQueue([]);
  await undoLedgerEntryEdit(edit);
  expect(await getBudgetNudgesSent()).toEqual([]);
});

describe('a budget back under its limit without an edit of the entry', () => {
  /** What every reminder rebuild does first (the rebuild itself is mocked here). */
  const rebuild = async () => resolveQueuedSpendAlerts(await getAlertQueue());

  it('says it again at a raised limit', async () => {
    await spend(1100000);
    await show();
    await setAlertQueue([]);
    const [{ budget }] = await listBudgetsForMonth();
    await updateBudget(budget.id, { limitAmountMinor: 2000000, rollover: false });
    await rebuild();
    expect(await getBudgetNudgesSent()).toEqual([]);
    await spend(1000000);
    expect(await budgetAlerts()).toEqual(['Food is ₹1,000 over budget']);
  });

  it('keeps the 80% alert counted while the budget stays above 80%', async () => {
    await spend(1100000);
    await setAlertQueue([]);
    const [{ budget }] = await listBudgetsForMonth();
    await updateBudget(budget.id, { limitAmountMinor: 1200000, rollover: false });
    await rebuild();
    expect(await getBudgetNudgesSent()).toEqual([`${budget.id}:${budget.periodMonth}:near`]);
  });

  it('leaves an earlier month and a budget with a waiting alert alone', async () => {
    await addBudgetNudgesSent(['old:2020-01:over']);
    await rebuild();
    expect(await getBudgetNudgesSent()).toEqual(['old:2020-01:over']);
    await spend(850000);
    await rebuild();
    expect((await getBudgetNudgesSent()).length).toBe(2);
  });

  it('gives it back when money given to a friend is taken off, and does not repeat it on undo', async () => {
    const asha = await createPerson({ name: 'Asha' });
    await recordMoneyGivenToPerson({
      personId: asha.id,
      accountId: bank,
      categoryId: food,
      amountMinor: 1100000,
      date: today,
    });
    await show();
    await setAlertQueue([]);
    const [entry] = await getPersonLedger(asha.id);
    const undo = await deleteLedgerEntry(entry.id);
    expect(await getBudgetNudgesSent()).toEqual([]);
    await restoreLedgerEntry(undo);
    expect(await budgetAlerts()).toEqual([]);
    expect(await getBudgetNudgesSent()).toHaveLength(2);
  });

  it('checks an entry with a friend that is edited upward, and its undo', async () => {
    const asha = await createPerson({ name: 'Asha' });
    await recordMoneyGivenToPerson({
      personId: asha.id,
      accountId: bank,
      categoryId: food,
      amountMinor: 100000,
      date: today,
    });
    const [entry] = await getPersonLedger(asha.id);
    const before = await updateLedgerEntry(entry.id, { amountMinor: 1100000, date: today, note: '' });
    expect(await budgetAlerts()).toEqual(['Food is ₹1,000 over budget']);
    await undoLedgerEntryEdit(before);
    expect(await budgetAlerts()).toEqual([]);
    expect(await getBudgetNudgesSent()).toEqual([]);
  });
});
