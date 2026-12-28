/** "Member since" is the local year: `accounts.created_at` is stored in UTC. */
import { createRealDataTestDb } from '@/test-support/realDataTestDb';

const mockTestDb = createRealDataTestDb();
jest.mock('@/db/client', () => ({ getDb: async () => mockTestDb }));

import { CREATE_TABLES_SQL } from '@/db/schema';
import { getMemberSinceYear } from '@/db/settings';

const original = process.env.TZ;
afterEach(() => {
  if (original === undefined) delete process.env.TZ;
  else process.env.TZ = original;
});

it('reads an account added early on 1 January in India as that year', async () => {
  process.env.TZ = 'Asia/Kolkata';
  await mockTestDb.execAsync(CREATE_TABLES_SQL);
  await mockTestDb.runAsync(
    "INSERT INTO accounts (id, name, type, created_at) VALUES ('a', 'Bank', 'bank', '2024-12-31 20:00:00')"
  );
  expect(await getMemberSinceYear()).toBe(2025);
});
