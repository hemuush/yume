/** Undo pressed after the entry was already restored from Recently deleted does nothing, and says nothing wrong. */
import { createRealDataTestDb } from '@/test-support/realDataTestDb';

const mockTestDb = createRealDataTestDb();
jest.mock('@/db/client', () => ({ getDb: async () => mockTestDb }));
jest.mock('@/lib/notifications', () => ({ rebuildNotifications: async () => true }));

import { CREATE_TABLES_SQL } from '@/db/schema';
import {
  createAccount,
  createCategory,
  createTransaction,
  deleteTransaction,
  restoreTransaction,
} from '@/db/ledger';
import { restoreDeletedEntry } from '@/db/recentlyDeleted';
import { setDefaultCurrency } from '@/db/settings';
import { toLocalIsoDate } from '@/lib/date';

beforeAll(async () => {
  await mockTestDb.execAsync(CREATE_TABLES_SQL);
  await setDefaultCurrency('INR');
});

it('leaves the one restored entry as it is', async () => {
  const account = await createAccount({ name: 'Bank', type: 'bank' });
  const category = await createCategory({ name: 'Food', kind: 'expense' });
  const entry = await createTransaction({
    type: 'expense',
    accountId: account.id,
    categoryId: category.id,
    amountMinor: 100,
    date: toLocalIsoDate(new Date()),
  });
  const snapshot = await deleteTransaction(entry.id);
  await restoreDeletedEntry(entry.id);
  await expect(restoreTransaction(snapshot)).resolves.toBeUndefined();
  expect(await mockTestDb.getAllAsync('SELECT id FROM transactions')).toHaveLength(1);
});
