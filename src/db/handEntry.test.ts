/** A repeat that was typed in by hand already is held for the person: not posted twice, and not dropped. */
import { createRealDataTestDb } from '@/test-support/realDataTestDb';

const mockTestDb = createRealDataTestDb();
jest.mock('@/db/client', () => ({ getDb: async () => mockTestDb }));
jest.mock('@/lib/notifications', () => ({ rebuildNotifications: async () => true }));

import { CREATE_TABLES_SQL } from '@/db/schema';
import { createAccount, createCategory, createTransaction } from '@/db/ledger';
import { createRecurringRule, listRecurringRules, runDueRecurringRules } from '@/db/recurring';
import { changeNextOccurrence } from '@/db/recurringOccurrence';
import { getStillToPayThisMonth } from '@/db/reports';
import { setDefaultCurrency } from '@/db/settings';

beforeAll(async () => {
  await mockTestDb.execAsync(CREATE_TABLES_SQL);
  await setDefaultCurrency('INR');
});

it('leaves a typed-in run waiting, until it is skipped', async () => {
  const bank = (await createAccount({ name: 'Bank', type: 'bank' })).id;
  const rent = (await createCategory({ name: 'Rent', kind: 'expense' })).id;
  const entry = { type: 'expense' as const, accountId: bank, categoryId: rent };
  const rule = await createRecurringRule({
    ...entry,
    amountMinor: 800_000,
    frequency: 'monthly',
    intervalCount: 1,
    nextRunDate: '2026-03-05',
  });
  // Two days early and a little more than usual: still this month's rent.
  await createTransaction({ ...entry, amountMinor: 820_000, date: '2026-03-03' });
  const count = async () =>
    (await mockTestDb.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM transactions'))!.n;

  expect(await runDueRecurringRules('2026-03-06')).toBe(0);
  expect(await count()).toBe(1);
  expect((await listRecurringRules())[0]).toMatchObject({ handEntered: true, nextRunDate: '2026-03-05' });
  expect(await getStillToPayThisMonth('2026-03-06')).toBe(0);

  await changeNextOccurrence(rule.id, '2026-03-05', { kind: 'skip' });
  expect((await listRecurringRules())[0].handEntered).toBeUndefined();
  // Next month nobody typed it, so it posts as usual.
  expect(await runDueRecurringRules('2026-04-05')).toBe(1);
});

it('posts a run whose amount is far from the typed one', async () => {
  const bank = (await createAccount({ name: 'Other', type: 'bank' })).id;
  const fee = (await createCategory({ name: 'Insurance', kind: 'expense' })).id;
  const entry = { type: 'expense' as const, accountId: bank, categoryId: fee };
  await createRecurringRule({
    ...entry,
    amountMinor: 372_000,
    frequency: 'monthly',
    intervalCount: 1,
    nextRunDate: '2026-05-01',
  });
  await createTransaction({ ...entry, amountMinor: 247_100, date: '2026-05-01' });
  expect(await runDueRecurringRules('2026-05-01')).toBeGreaterThanOrEqual(1);
});
