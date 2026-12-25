/** The icon and colour a goal is given, on real SQLite. Made-up figures. */
import { createRealDataTestDb } from '@/test-support/realDataTestDb';

const mockTestDb = createRealDataTestDb();
jest.mock('@/db/client', () => ({ getDb: async () => mockTestDb }));
jest.mock('@/lib/notifications', () => ({ rebuildNotifications: async () => {} }));

import { CREATE_TABLES_SQL } from '@/db/schema';
import { createSavingsGoal, listSavingsGoals, updateSavingsGoal } from '@/db/savingsGoals';
import { goalColorAt } from '@/lib/goalLook';

const base = { targetAmountMinor: 10_000_000, targetDate: null, linkedAccountId: null };

beforeAll(async () => {
  await mockTestDb.execAsync(CREATE_TABLES_SQL);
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
