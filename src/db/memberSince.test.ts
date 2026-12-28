/** "Member since" is the local year: `accounts.created_at` is stored in UTC. */
import { createRealDataTestDb } from '@/test-support/realDataTestDb';
import { setTimeZone } from '@/test-support/timeZone';

const mockTestDb = createRealDataTestDb();
jest.mock('@/db/client', () => ({ getDb: async () => mockTestDb }));

import { CREATE_TABLES_SQL } from '@/db/schema';
import { getMemberSinceYear } from '@/db/settings';

let restoreZone = () => {};
afterEach(() => restoreZone());

it('reads the year an account was added in local time: 2025 in India, still 2024 in London', async () => {
  await mockTestDb.execAsync(CREATE_TABLES_SQL);
  await mockTestDb.runAsync(
    "INSERT INTO accounts (id, name, type, created_at) VALUES ('a', 'Bank', 'bank', '2024-12-31 20:00:00')"
  );
  restoreZone = setTimeZone('Asia/Kolkata');
  expect(await getMemberSinceYear()).toBe(2025);
  restoreZone();
  restoreZone = setTimeZone('Europe/London');
  expect(await getMemberSinceYear()).toBe(2024);
});
