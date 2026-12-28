/**
 * A rule stored with an interval of 0 (a damaged or hand-edited backup is the only way in: the app's own forms
 * require 1 or more) must not post the same date over and over when the job runs.
 */
import { createRealDataTestDb } from '@/test-support/realDataTestDb';

const mockTestDb = createRealDataTestDb();
jest.mock('@/db/client', () => ({ getDb: async () => mockTestDb }));
jest.mock('@/lib/notifications', () => ({ rebuildNotifications: async () => {} }));

import { CREATE_TABLES_SQL } from '@/db/schema';
import { createAccount, createCategory, listTransactions } from '@/db/ledger';
import { runDueRecurringRules, createRecurringRule, listRecurringRules } from '@/db/recurring';
import { changeNextOccurrence } from '@/db/recurringOccurrence';
import { buildBackupSnapshot, restoreFromSnapshot } from '@/lib/backup';

it('posts a zero-interval rule once for its date, not once per loop', async () => {
  await mockTestDb.execAsync(CREATE_TABLES_SQL);
  const bank = await createAccount({ name: 'Bank', type: 'bank', openingBalanceMinor: 0 });
  const bills = await createCategory({ name: 'Bills', kind: 'expense' });
  await mockTestDb.runAsync(
    `INSERT INTO recurring_rules (id, type, account_id, category_id, amount_minor, note, frequency, interval_count, next_run_date, active, posting_mode)
     VALUES ('zero', 'expense', ?, ?, 5000, 'Zero', 'monthly', 0, '2026-12-01', 1, 'automatic')`,
    [bank.id, bills.id]
  );
  await runDueRecurringRules('2026-12-03');
  const posted = (await listTransactions({ limit: 1000 })).filter((t) => t.note === 'Zero');
  expect(posted.map((t) => t.date)).toEqual(['2026-12-01']);
});

it('skipping a zero-interval occurrence still moves on', async () => {
  await mockTestDb.runAsync(
    "UPDATE recurring_rules SET next_run_date = '2026-12-01', active = 1 WHERE id = 'zero'"
  );
  await changeNextOccurrence('zero', '2026-12-01', { kind: 'skip' });
  expect((await listRecurringRules())[0].nextRunDate).toBe('2027-01-01');
});

it('restore turns away a backup with a zero interval and leaves current data alone', async () => {
  await mockTestDb.execAsync('DELETE FROM recurring_rules; DELETE FROM transactions;');
  const [bank] = (await mockTestDb.getAllAsync('SELECT id FROM accounts')) as { id: string }[];
  const [bills] = (await mockTestDb.getAllAsync("SELECT id FROM categories WHERE name = 'Bills'")) as {
    id: string;
  }[];
  await createRecurringRule({
    type: 'expense',
    accountId: bank.id,
    categoryId: bills.id,
    amountMinor: 7000,
    note: 'Keep me',
    frequency: 'monthly',
    intervalCount: 1,
    nextRunDate: '2027-01-01',
  });
  const snapshot = JSON.parse(JSON.stringify(await buildBackupSnapshot()));
  snapshot.tables.recurring_rules[0].interval_count = 0;
  await expect(restoreFromSnapshot(snapshot)).rejects.toThrow('invalid scheduled entry');
  expect((await listRecurringRules()).map((r) => r.note)).toEqual(['Keep me']);
});
