/**
 * A card's "at least" minimum due is typed by hand and parsed outside toMinor, so it must meet the same amount cap
 * as every other amount: a value the backup restore refuses (above the cap) must not be saved in the first place,
 * or the person's own backup could not be restored.
 */
import { createRealDataTestDb } from '@/test-support/realDataTestDb';

const mockTestDb = createRealDataTestDb();
jest.mock('@/db/client', () => ({ getDb: async () => mockTestDb }));
jest.mock('@/lib/notifications', () => ({ rebuildNotifications: async () => {} }));

import { CREATE_TABLES_SQL } from '@/db/schema';
import { createAccount } from '@/db/ledger';
import { MAX_AMOUNT_MINOR } from '@/lib/amountLimits';
import { buildBackupSnapshot, restoreFromSnapshot } from '@/lib/backup';

const card = (floor: number) =>
  createAccount({
    name: `Card ${floor}`,
    type: 'credit_card',
    openingBalanceMinor: 0,
    creditLimitMinor: 100000,
    statementDay: 5,
    dueDay: 25,
    minDueBp: 500,
    minDueFloorMinor: floor,
  });

beforeAll(async () => {
  await mockTestDb.execAsync(CREATE_TABLES_SQL);
});

it('refuses a floor above the amount cap, and a backup of an accepted one restores', async () => {
  await expect(card(MAX_AMOUNT_MINOR + 1)).rejects.toThrow(/floor/i);
  await card(MAX_AMOUNT_MINOR);
  const snapshot = await buildBackupSnapshot();
  await expect(restoreFromSnapshot(snapshot)).resolves.toBeDefined();
});
