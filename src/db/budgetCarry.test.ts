/** A new month starts with the last one's budgets, once: what the person deletes stays deleted and nothing old is changed. */
import { createRealDataTestDb } from '@/test-support/realDataTestDb';

let mockDb = createRealDataTestDb();
jest.mock('@/db/client', () => ({ getDb: async () => mockDb }));
jest.mock('@/lib/notifications', () => ({ rebuildNotifications: async () => true }));

import { CREATE_TABLES_SQL } from '@/db/schema';
import { carryBudgetsForward } from '@/db/budgetCarry';
import { createBudget, deleteBudget, listBudgetsForMonth, listLapsedBudgets } from '@/db/budgets';
import { resetSettingsCache } from '@/db/settings';

const add = (categoryId: string, periodMonth: string, rollover = false) =>
  createBudget({ categoryId, limitAmountMinor: 10000, rollover, periodMonth });
const inMonth = async (month: string) =>
  (await listBudgetsForMonth(month)).map((b) => b.budget.categoryId).sort();

beforeEach(async () => {
  mockDb = createRealDataTestDb();
  resetSettingsCache();
  await mockDb.execAsync(CREATE_TABLES_SQL);
  await mockDb.runAsync(
    "INSERT INTO categories (id,name,kind) VALUES ('food','Food','expense'),('fun','Fun','expense'),('rent','Rent','expense')"
  );
});

it('carries every budget into the new month, once, and never brings a deleted one back', async () => {
  await carryBudgetsForward('2026-10');
  const food = await add('food', '2026-10');
  await add('fun', '2026-10', true);
  expect(await carryBudgetsForward('2026-11')).toBe(2);
  expect(await carryBudgetsForward('2026-11')).toBe(0);
  const carried = (await listBudgetsForMonth('2026-11')).find((b) => b.budget.categoryId === 'fun')!;
  expect(carried.budget).toMatchObject({ limitAmountMinor: 10000, rollover: true, movedMinor: 0 });
  expect(carried.effectiveLimitMinor).toBe(20000);
  await deleteBudget(carried.budget.id);
  expect(await carryBudgetsForward('2026-11')).toBe(0);
  expect(await listLapsedBudgets('2026-11')).toEqual([]);
  await carryBudgetsForward('2026-12');
  expect(await inMonth('2026-12')).toEqual(['food']);
  expect(
    (await mockDb.getFirstAsync<{ n: number }>('SELECT COUNT(*) n FROM budgets WHERE id = ?', [food.id]))!.n
  ).toBe(1);
});

it('stays empty after the last budget is deleted, instead of going back to an older month', async () => {
  await add('food', '2026-10');
  await carryBudgetsForward('2026-11');
  await deleteBudget((await listBudgetsForMonth('2026-11'))[0].budget.id);
  expect(await carryBudgetsForward('2026-12')).toBe(0);
  expect(await inMonth('2026-12')).toEqual([]);
});

it('goes past months that were skipped, and gives up after a year', async () => {
  await add('food', '2026-08');
  expect(await carryBudgetsForward('2026-11')).toBe(1);
  // Not filled in on the first run: those months went without a budget in the older version.
  expect(await inMonth('2026-10')).toEqual([]);
  // From then on a month in which Yume was not opened keeps its budgets.
  expect(await carryBudgetsForward('2027-01')).toBe(2);
  expect(await inMonth('2026-12')).toEqual(['food']);
  expect(await carryBudgetsForward('2028-03')).toBe(0);
});

it('leaves a month that was set up by hand before the update alone, still offering the rest', async () => {
  await add('food', '2026-10');
  await add('fun', '2026-10');
  await add('food', '2026-11');
  expect(await carryBudgetsForward('2026-11')).toBe(0);
  expect((await listLapsedBudgets('2026-11')).map((l) => l.categoryId)).toEqual(['fun']);
  expect(await carryBudgetsForward('2026-12')).toBe(1);
});

it('carries the limit the person set, not what covering another budget made of it, and skips archived ones', async () => {
  const food = await add('food', '2026-10');
  await add('rent', '2026-10');
  await mockDb.runAsync('UPDATE budgets SET limit_amount_minor = 13000, moved_minor = 3000 WHERE id = ?', [
    food.id,
  ]);
  await mockDb.runAsync("UPDATE categories SET archived = 1 WHERE id = 'rent'");
  await carryBudgetsForward('2026-11');
  const list = await listBudgetsForMonth('2026-11');
  expect(list.map((b) => [b.budget.categoryId, b.budget.limitAmountMinor])).toEqual([['food', 10000]]);
});

it('does not redo a month when the date steps back over midnight', async () => {
  await add('food', '2026-10');
  await carryBudgetsForward('2026-11');
  await deleteBudget((await listBudgetsForMonth('2026-11'))[0].budget.id);
  expect(await carryBudgetsForward('2026-10')).toBe(0);
  expect(await carryBudgetsForward('2026-11')).toBe(0);
});

describe('the month the update came in', () => {
  const sent = (key: string) =>
    mockDb.runAsync("INSERT INTO settings (key, value) VALUES ('budget_nudges_sent', ?)", [
      JSON.stringify([key]),
    ]);

  it('does not bring back a budget that an alert shows was deleted this month; it can still be continued', async () => {
    await add('food', '2026-10');
    const gone = await add('food', '2026-11');
    await sent(`${gone.id}:2026-11:near`);
    await deleteBudget(gone.id);
    expect(await carryBudgetsForward('2026-11')).toBe(0);
    expect(await inMonth('2026-11')).toEqual([]);
    expect((await listLapsedBudgets('2026-11')).map((l) => l.categoryId)).toEqual(['food']);
    expect(await carryBudgetsForward('2026-12')).toBe(0);
  });

  it('is not put off by an alert of an earlier month', async () => {
    await add('food', '2026-10');
    await sent('gone:2026-10:over');
    expect(await carryBudgetsForward('2026-11')).toBe(1);
  });
});

it('fills this month after an older backup, made before budgets carried on, is put back', async () => {
  await add('food', '2026-10');
  await carryBudgetsForward('2026-11');
  // The restore replaces the budgets and the note of the month that was done together.
  await mockDb.execAsync("DELETE FROM budgets; DELETE FROM settings WHERE key = 'budgets_carried_month'");
  await add('fun', '2026-09');
  resetSettingsCache();
  expect(await carryBudgetsForward('2026-11')).toBe(1);
  expect(await inMonth('2026-11')).toEqual(['fun']);
});

it('crosses the new year', async () => {
  await carryBudgetsForward('2026-12');
  await add('food', '2026-12');
  await carryBudgetsForward('2026-12');
  expect(await carryBudgetsForward('2027-01')).toBe(1);
  expect(await inMonth('2027-01')).toEqual(['food']);
});

it('puts nothing in when saving fails, and does it on the next try', async () => {
  await add('food', '2026-10');
  await add('fun', '2026-10');
  await mockDb.execAsync(
    "CREATE TRIGGER full BEFORE INSERT ON settings BEGIN SELECT RAISE(ABORT, 'disk is full'); END"
  );
  await expect(carryBudgetsForward('2026-11')).rejects.toThrow('disk is full');
  expect(await inMonth('2026-11')).toEqual([]);
  await mockDb.execAsync('DROP TRIGGER full');
  expect(await carryBudgetsForward('2026-11')).toBe(2);
});
