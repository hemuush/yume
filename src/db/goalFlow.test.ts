/** What went into each goal lately, on real SQLite, and the icon and colour a goal is given. Made-up figures. */
import { createRealDataTestDb } from '@/test-support/realDataTestDb';

const mockTestDb = createRealDataTestDb();
jest.mock('@/db/client', () => ({ getDb: async () => mockTestDb }));
jest.mock('@/lib/notifications', () => ({ rebuildNotifications: async () => {} }));

import { CREATE_TABLES_SQL } from '@/db/schema';
import { createAccount, createTransaction } from '@/db/ledger';
import { listGoalFlows, listGoalMonths } from '@/db/goalHistory';
import { contributeToGoal, createSavingsGoal, listSavingsGoals, updateSavingsGoal } from '@/db/savingsGoals';
import { goalColorAt } from '@/lib/goalLook';

const TODAY = '2026-12-23';
const base = { targetAmountMinor: 10_000_000, targetDate: null, linkedAccountId: null };
/** A contribution made at local noon on a day. */
async function add(id: string, day: string, minor: number) {
  await contributeToGoal(id, minor);
  const at = new Date(`${day}T12:00:00`).toISOString().slice(0, 19).replace('T', ' ');
  await mockTestDb.runAsync(
    'UPDATE goal_activity SET created_at = ? WHERE rowid = (SELECT MAX(rowid) FROM goal_activity)',
    [at]
  );
}
const createdOn = (id: string, day: string) =>
  mockTestDb.runAsync('UPDATE savings_goals SET created_at = ? WHERE id = ?', [`${day} 06:00:00`, id]);
const flowOf = async (id: string, today = TODAY) => (await listGoalFlows(today)).find((f) => f.id === id);

beforeAll(async () => {
  await mockTestDb.execAsync(CREATE_TABLES_SQL);
});

it('adds up this month and the last three, less what was taken out, and leaves the opening entry out', async () => {
  const g = await createSavingsGoal({ ...base, name: 'Trip' });
  await add(g.id, '2026-09-23', 5000);
  await add(g.id, '2026-09-24', 100);
  await add(g.id, '2026-11-30', 200);
  await add(g.id, '2026-12-01', 400);
  await add(g.id, '2026-12-20', -50);
  await mockTestDb.runAsync(
    `INSERT INTO goal_activity (id, goal_id, amount_minor, balance_after_minor, kind, currency, created_at)
     VALUES ('open', ?, 9999, 9999, 'opening', 'INR', '2026-12-02 06:00:00')`,
    [g.id]
  );
  expect(await flowOf(g.id)).toEqual({ id: g.id, monthMinor: 350, recentMinor: 650 });
  expect(await listGoalMonths(g.id, TODAY)).toEqual([
    { month: '2026-09-01', minor: 5100 },
    { month: '2026-10-01', minor: 0 },
    { month: '2026-11-01', minor: 200 },
    { month: '2026-12-01', minor: 350 },
  ]);
});

it('counts a deposit made on the same day each month exactly three times', async () => {
  const g = await createSavingsGoal({ ...base, name: 'Monthly' });
  for (const m of ['2026-11', '2026-12', '2027-01', '2027-02', '2027-03']) await add(g.id, `${m}-01`, 100);
  expect((await flowOf(g.id, '2027-03-01'))?.recentMinor).toBe(300);
});

it('reads a followed account’s entries, not its value updates, less what is reserved in it, from the goal’s first day', async () => {
  const bank = await createAccount({
    name: 'Bank',
    type: 'bank',
    currency: 'INR',
    openingBalanceMinor: 9_000_000,
  });
  const pot = await createAccount({
    name: 'Pot',
    type: 'savings',
    currency: 'INR',
    openingBalanceMinor: 1_000_000,
  });
  const move = (date: string, amountMinor: number) =>
    createTransaction({
      type: 'transfer',
      accountId: bank.id,
      toAccountId: pot.id,
      categoryId: null,
      amountMinor,
      date,
      note: '',
    });
  await move('2026-10-05', 1000);
  await move('2026-11-05', 2000);
  await move('2026-12-05', 4000);
  const g = await createSavingsGoal({
    ...base,
    name: 'Pot goal',
    linkedAccountId: pot.id,
    tracksAccount: true,
  });
  await createdOn(g.id, '2026-01-01');
  expect(await flowOf(g.id)).toMatchObject({ monthMinor: 4000, recentMinor: 7000 });

  const kept = await createSavingsGoal({
    ...base,
    name: 'Kept',
    linkedAccountId: pot.id,
    reservesAccount: true,
  });
  await add(kept.id, '2026-12-06', 500);
  expect(await flowOf(g.id)).toMatchObject({ monthMinor: 3500, recentMinor: 6500 });
  expect(await flowOf(kept.id)).toMatchObject({ monthMinor: 500, recentMinor: 500 });

  // A goal that only started following in November is not credited with October.
  await createdOn(g.id, '2026-11-01');
  expect((await flowOf(g.id))?.recentMinor).toBe(5500);
});

it('gives each new goal an icon and the next colour, and keeps them when it is edited without them', async () => {
  const before = (await listSavingsGoals(true)).length;
  const a = await createSavingsGoal({ ...base, name: 'New laptop' });
  const b = await createSavingsGoal({ ...base, name: 'Something', icon: 'car', color: '#C9B8FF' });
  expect(a).toMatchObject({ icon: 'laptop', color: goalColorAt(before) });
  expect(b).toMatchObject({ icon: 'car', color: '#C9B8FF' });
  await updateSavingsGoal(b.id, { ...base, name: 'Renamed' });
  const list = await listSavingsGoals();
  expect(list.find((g) => g.id === b.id)).toMatchObject({ name: 'Renamed', icon: 'car', color: '#C9B8FF' });
});
