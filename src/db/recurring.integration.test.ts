/**
 * Recurring rules on real SQLite, in their own file for a fresh in-memory DB: runDueRecurringRules mutates
 * next_run_date/active, which would interfere with loan/person tests sharing a DB (harness: realDataTestDb).
 */
import { createRealDataTestDb } from '@/test-support/realDataTestDb';

const mockTestDb = createRealDataTestDb();
jest.mock('@/db/client', () => ({
  getDb: async () => mockTestDb,
}));
jest.mock('@/lib/notifications', () => ({ rebuildNotifications: async () => {} }));

import { CREATE_TABLES_SQL } from '@/db/schema';
import {
  archiveAccount,
  archiveCategory,
  createAccount,
  createCategory,
  listTransactions,
  unarchiveCategory,
} from '@/db/ledger';
import {
  createRecurringRule,
  listRecurringRules,
  updateRecurringRule,
  setRecurringRuleActive,
  deleteRecurringRule,
  restoreRecurringRule,
  runDueRecurringRules,
} from '@/db/recurring';

describe('recurring rules', () => {
  let accountId: string;
  let expenseCategoryId: string;

  beforeAll(async () => {
    await mockTestDb.execAsync(CREATE_TABLES_SQL);
    const account = await createAccount({
      name: 'Bank',
      type: 'bank',
      currency: 'INR',
      openingBalanceMinor: 100000,
    });
    accountId = account.id;
    expenseCategoryId = (await createCategory({ name: 'Subscriptions', kind: 'expense' })).id;
  });

  it('creates a rule and validates the same way createTransaction does', async () => {
    await expect(
      createRecurringRule({
        type: 'expense',
        accountId,
        amountMinor: 0,
        frequency: 'monthly',
        intervalCount: 1,
        nextRunDate: '2026-01-01',
      })
    ).rejects.toThrow('positive number');

    await expect(
      createRecurringRule({
        type: 'expense',
        accountId,
        categoryId: expenseCategoryId,
        amountMinor: 1000,
        frequency: 'monthly',
        intervalCount: 0,
        nextRunDate: '2026-01-01',
      })
    ).rejects.toThrow('interval');

    const rule = await createRecurringRule({
      type: 'expense',
      accountId,
      categoryId: expenseCategoryId,
      amountMinor: 49900,
      note: 'Netflix',
      frequency: 'monthly',
      intervalCount: 1,
      nextRunDate: '2026-01-01',
    });
    expect(rule.active).toBe(true);
    expect(rule.nextRunDate).toBe('2026-01-01');
  });

  it('runDueRecurringRules creates one transaction per missed occurrence and advances next_run_date past today', async () => {
    const rule = await createRecurringRule({
      type: 'expense',
      accountId,
      categoryId: expenseCategoryId,
      amountMinor: 20000,
      note: 'Catch-up Rent',
      frequency: 'monthly',
      intervalCount: 1,
      nextRunDate: '2026-01-01',
    });

    // Four occurrences (Jan 1 … Apr 1) should have run by "today" = April 1st; the shared DB also has the
    // previous test's still-due "Netflix" rule, so `created` covers both and isn't asserted directly.
    const created = await runDueRecurringRules('2026-04-01');
    expect(created).toBeGreaterThanOrEqual(4);

    const txs = await listTransactions({ limit: 1000 });
    const rentTxs = txs.filter((t) => t.note === 'Catch-up Rent');
    expect(rentTxs).toHaveLength(4);
    expect(rentTxs.map((t) => t.date).sort()).toEqual([
      '2026-01-01',
      '2026-02-01',
      '2026-03-01',
      '2026-04-01',
    ]);

    const [refreshed] = (await listRecurringRules()).filter((r) => r.id === rule.id);
    expect(refreshed.nextRunDate).toBe('2026-05-01');
    expect(refreshed.active).toBe(true);

    // Running again the same day must not create duplicates.
    const createdAgain = await runDueRecurringRules('2026-04-01');
    expect(createdAgain).toBe(0);
  });

  it('deactivates a rule once its occurrences pass the end date', async () => {
    const rule = await createRecurringRule({
      type: 'expense',
      accountId,
      categoryId: expenseCategoryId,
      amountMinor: 5000,
      note: 'Short Trial',
      frequency: 'monthly',
      intervalCount: 1,
      nextRunDate: '2026-06-01',
      endDate: '2026-07-15',
    });
    await runDueRecurringRules('2026-09-01');
    const [refreshed] = (await listRecurringRules()).filter((r) => r.id === rule.id);
    expect(refreshed.active).toBe(false);

    const txs = (await listTransactions({ limit: 1000 })).filter((t) => t.note === 'Short Trial');
    // June 1 and July 1 are on/before the end date; August 1 would be past it.
    expect(txs).toHaveLength(2);
  });

  it('setRecurringRuleActive pauses a rule so runDueRecurringRules skips it', async () => {
    const rule = await createRecurringRule({
      type: 'expense',
      accountId,
      categoryId: expenseCategoryId,
      amountMinor: 3000,
      note: 'Paused Rule',
      frequency: 'weekly',
      intervalCount: 1,
      nextRunDate: '2026-01-01',
    });
    await setRecurringRuleActive(rule.id, false);
    await runDueRecurringRules('2026-12-01');
    const txs = (await listTransactions({ limit: 1000 })).filter((t) => t.note === 'Paused Rule');
    expect(txs).toHaveLength(0);
  });

  it('resuming a paused rule moves its next run up to today instead of posting every missed occurrence', async () => {
    const rule = await createRecurringRule({
      type: 'expense',
      accountId,
      categoryId: expenseCategoryId,
      amountMinor: 3000,
      note: 'Resumed Rule',
      frequency: 'monthly',
      intervalCount: 1,
      nextRunDate: '2036-01-31',
    });
    await setRecurringRuleActive(rule.id, false);
    await setRecurringRuleActive(rule.id, true, '2036-05-10');
    let [stored] = (await listRecurringRules()).filter((r) => r.id === rule.id);
    // The rule's own day survives the jump: the 31st, clamped only where the month is short.
    expect(stored.nextRunDate).toBe('2036-05-31');
    expect(stored.active).toBe(true);
    await runDueRecurringRules('2036-05-31');
    const dates = (await listTransactions({ limit: 1000 }))
      .filter((t) => t.note === 'Resumed Rule')
      .map((t) => t.date);
    expect(dates).toEqual(['2036-05-31']);

    // A next run already on or after today is left alone.
    await setRecurringRuleActive(rule.id, false);
    await setRecurringRuleActive(rule.id, true, '2036-06-01');
    [stored] = (await listRecurringRules()).filter((r) => r.id === rule.id);
    expect(stored.nextRunDate).toBe('2036-06-30');
    await setRecurringRuleActive(rule.id, false);
  });

  it('updateRecurringRule changes the amount/cadence and deleteRecurringRule removes it', async () => {
    const rule = await createRecurringRule({
      type: 'expense',
      accountId,
      categoryId: expenseCategoryId,
      amountMinor: 1000,
      frequency: 'daily',
      intervalCount: 1,
      nextRunDate: '2026-01-01',
    });
    const updated = await updateRecurringRule(rule.id, {
      type: 'expense',
      accountId,
      categoryId: expenseCategoryId,
      amountMinor: 2000,
      frequency: 'weekly',
      intervalCount: 2,
      nextRunDate: '2026-01-01',
    });
    expect(updated.amountMinor).toBe(2000);
    expect(updated.frequency).toBe('weekly');
    expect(updated.intervalCount).toBe(2);

    await deleteRecurringRule(rule.id);
    const remaining = (await listRecurringRules()).filter((r) => r.id === rule.id);
    expect(remaining).toHaveLength(0);
  });

  it('undoing a delete puts the exact rule back, still due, without touching what it posted', async () => {
    const rule = await createRecurringRule({
      type: 'expense',
      accountId,
      categoryId: expenseCategoryId,
      amountMinor: 64900,
      note: 'Undo test rule',
      frequency: 'monthly',
      intervalCount: 1,
      nextRunDate: '2026-01-31',
      endDate: '2027-01-31',
    });
    await runDueRecurringRules('2026-02-01');
    const read = () => mockTestDb.getFirstAsync('SELECT * FROM recurring_rules WHERE id = ?', [rule.id]);
    const posted = async () =>
      (await listTransactions({ limit: 1000 })).filter((t) => t.note === 'Undo test rule');
    const before = await read();
    expect(before).toMatchObject({ next_run_date: '2026-02-28', anchor_day: 31 });
    expect(await posted()).toHaveLength(1);

    const deleted = await deleteRecurringRule(rule.id);
    expect(await read()).toBeNull();
    expect(await runDueRecurringRules('2026-03-01')).toBe(0);
    expect(await posted()).toHaveLength(1);

    await restoreRecurringRule(deleted);
    expect(await read()).toEqual(before);
    // The run missed while it was deleted posts once, and the 31st is still its real day.
    await runDueRecurringRules('2026-03-01');
    expect(await posted()).toHaveLength(2);
    expect(await read()).toMatchObject({ next_run_date: '2026-03-31' });
    await deleteRecurringRule(rule.id);
  });

  it('a changed interval keeps the real day of a rule that shows a clamped date', async () => {
    const input = {
      type: 'expense' as const,
      accountId,
      categoryId: expenseCategoryId,
      amountMinor: 5000,
      note: 'Interval on the 31st',
      frequency: 'monthly' as const,
      intervalCount: 1,
      nextRunDate: '2026-02-28',
    };
    const rule = await createRecurringRule({ ...input, anchorDay: 31 });
    expect((await updateRecurringRule(rule.id, { ...input, intervalCount: 2 })).anchorDay).toBe(31);
    expect((await updateRecurringRule(rule.id, { ...input, frequency: 'yearly' })).anchorDay).toBe(31);
    // A date the person moved is the new day.
    expect((await updateRecurringRule(rule.id, { ...input, nextRunDate: '2026-02-27' })).anchorDay).toBe(27);
    // A weekly rule has no day of the month to keep.
    await updateRecurringRule(rule.id, { ...input, frequency: 'weekly' });
    await mockTestDb.runAsync('UPDATE recurring_rules SET anchor_day = 3 WHERE id = ?', [rule.id]);
    expect((await updateRecurringRule(rule.id, input)).anchorDay).toBe(28);
    await deleteRecurringRule(rule.id);
  });

  it('a changed interval still steps from the date a postponed run was moved from', async () => {
    const input = {
      type: 'expense' as const,
      accountId,
      categoryId: expenseCategoryId,
      amountMinor: 5000,
      note: 'Postponed over the month end',
      frequency: 'monthly' as const,
      intervalCount: 1,
      nextRunDate: '2027-02-05',
    };
    const rule = await createRecurringRule(input);
    await mockTestDb.runAsync(
      "UPDATE recurring_rules SET scheduled_date = '2027-01-31', anchor_day = 31 WHERE id = ?",
      [rule.id]
    );
    expect(await updateRecurringRule(rule.id, { ...input, intervalCount: 2 })).toMatchObject({
      scheduledDate: '2027-01-31',
      anchorDay: 31,
    });
    // Picking another date is a new start.
    expect(await updateRecurringRule(rule.id, { ...input, nextRunDate: '2027-02-06' })).toMatchObject({
      scheduledDate: null,
      anchorDay: 6,
    });
    await deleteRecurringRule(rule.id);
  });

  it('isolates a single rule failure so it does not abort the rest of the batch', async () => {
    // A rule whose category was removed via raw SQL: ON DELETE SET NULL leaves categoryId null, which
    // createTransaction rejects; one failing rule must not abort the whole batch.
    const doomedCategory = await createCategory({ name: 'Doomed Category', kind: 'expense' });
    const poisoned = await createRecurringRule({
      type: 'expense',
      accountId,
      categoryId: doomedCategory.id,
      amountMinor: 4000,
      note: 'Poisoned Rule',
      frequency: 'monthly',
      intervalCount: 1,
      nextRunDate: '2027-01-01',
    });
    await mockTestDb.runAsync('DELETE FROM categories WHERE id = ?', [doomedCategory.id]);

    const healthy = await createRecurringRule({
      type: 'expense',
      accountId,
      categoryId: expenseCategoryId,
      amountMinor: 6000,
      note: 'Healthy Rule',
      frequency: 'monthly',
      intervalCount: 1,
      nextRunDate: '2027-01-01',
    });

    const created = await runDueRecurringRules('2027-01-01');
    expect(created).toBeGreaterThanOrEqual(1);

    // The healthy rule still ran despite the poisoned one failing first.
    const healthyTxs = (await listTransactions({ limit: 1000 })).filter((t) => t.note === 'Healthy Rule');
    expect(healthyTxs).toHaveLength(1);
    const [refreshedHealthy] = (await listRecurringRules()).filter((r) => r.id === healthy.id);
    expect(refreshedHealthy.active).toBe(true);

    // The poisoned rule was deactivated rather than retried forever.
    const poisonedTxs = (await listTransactions({ limit: 1000 })).filter((t) => t.note === 'Poisoned Rule');
    expect(poisonedTxs).toHaveLength(0);
    const [refreshedPoisoned] = (await listRecurringRules()).filter((r) => r.id === poisoned.id);
    expect(refreshedPoisoned.active).toBe(false);
  });

  it('retries an occurrence after a failed SQLite write without disabling its rule', async () => {
    const due = '2027-02-01';
    const rule = await createRecurringRule({
      type: 'expense',
      accountId,
      categoryId: expenseCategoryId,
      amountMinor: 2500,
      note: 'Retry test',
      frequency: 'monthly',
      intervalCount: 1,
      nextRunDate: due,
    });
    await mockTestDb.execAsync(`
      CREATE TRIGGER fail_recurring_write BEFORE INSERT ON transactions
      WHEN NEW.rule_id = '${rule.id}'
      BEGIN SELECT RAISE(ABORT, 'simulated temporary database failure'); END
    `);
    try {
      await runDueRecurringRules(due);
      expect((await listRecurringRules()).find((item) => item.id === rule.id)).toMatchObject({
        active: true,
        nextRunDate: due,
      });
      expect((await listTransactions({ limit: 1000 })).some((entry) => entry.note === 'Retry test')).toBe(
        false
      );
    } finally {
      await mockTestDb.execAsync('DROP TRIGGER fail_recurring_write');
    }
    await runDueRecurringRules(due);
    expect(
      (await listTransactions({ limit: 1000 })).filter((entry) => entry.note === 'Retry test')
    ).toHaveLength(1);
    await deleteRecurringRule(rule.id);
  });

  it('a monthly rule on the 31st posts once in every month, clamping short months and returning to the 31st', async () => {
    const rule = await createRecurringRule({
      type: 'expense',
      accountId,
      categoryId: expenseCategoryId,
      amountMinor: 1500,
      note: 'Month-end Rule',
      frequency: 'monthly',
      intervalCount: 1,
      nextRunDate: '2030-01-31',
    });

    await runDueRecurringRules('2030-05-31');

    const dates = (await listTransactions({ limit: 1000 }))
      .filter((t) => t.note === 'Month-end Rule')
      .map((t) => t.date)
      .sort();
    expect(dates).toEqual(['2030-01-31', '2030-02-28', '2030-03-31', '2030-04-30', '2030-05-31']);
    const [refreshed] = (await listRecurringRules()).filter((r) => r.id === rule.id);
    expect(refreshed.nextRunDate).toBe('2030-06-30');
    await setRecurringRuleActive(rule.id, false);
  });

  it('editing only the amount while the next run sits on a clamped day keeps the rule on its real day', async () => {
    const rule = await createRecurringRule({
      type: 'expense',
      accountId,
      categoryId: expenseCategoryId,
      amountMinor: 1500,
      note: 'Anchored Edit Rule',
      frequency: 'monthly',
      intervalCount: 1,
      nextRunDate: '2032-01-31',
    });
    await runDueRecurringRules('2032-01-31'); // next run is now the clamped 2032-02-29
    const [afterRun] = (await listRecurringRules()).filter((r) => r.id === rule.id);
    expect(afterRun.nextRunDate).toBe('2032-02-29');

    await updateRecurringRule(rule.id, {
      type: 'expense',
      accountId,
      categoryId: expenseCategoryId,
      amountMinor: 2500,
      note: 'Anchored Edit Rule',
      frequency: 'monthly',
      intervalCount: 1,
      nextRunDate: afterRun.nextRunDate,
    });
    await runDueRecurringRules('2032-02-29');
    const [afterEdit] = (await listRecurringRules()).filter((r) => r.id === rule.id);
    expect(afterEdit.nextRunDate).toBe('2032-03-31');
    await setRecurringRuleActive(rule.id, false);
  });

  it('a new rule keeps the day asked for when its first run is that day clamped to a short month', async () => {
    const create = (nextRunDate: string, anchorDay?: number) =>
      createRecurringRule({
        type: 'expense',
        accountId,
        categoryId: expenseCategoryId,
        amountMinor: 100,
        frequency: 'monthly',
        intervalCount: 1,
        nextRunDate,
        anchorDay,
      });
    const rules = [
      await create('2027-02-28', 31),
      await create('2027-04-15', 31),
      await create('2027-04-30', 35),
      await create('2027-02-28'),
    ];
    // Clamped, so kept; not that day; not a day at all; none asked for.
    expect(rules.map((r) => r.anchorDay)).toEqual([31, 15, 30, 28]);
    for (const r of rules) await deleteRecurringRule(r.id);
  });

  it('a rule saved before anchor_day existed keeps stepping from its stored day', async () => {
    const rule = await createRecurringRule({
      type: 'expense',
      accountId,
      categoryId: expenseCategoryId,
      amountMinor: 1500,
      note: 'Legacy Anchor Rule',
      frequency: 'monthly',
      intervalCount: 1,
      nextRunDate: '2033-01-15',
    });
    await mockTestDb.runAsync('UPDATE recurring_rules SET anchor_day = NULL WHERE id = ?', [rule.id]);

    await runDueRecurringRules('2033-03-15');

    const dates = (await listTransactions({ limit: 1000 }))
      .filter((t) => t.note === 'Legacy Anchor Rule')
      .map((t) => t.date)
      .sort();
    expect(dates).toEqual(['2033-01-15', '2033-02-15', '2033-03-15']);
    await setRecurringRuleActive(rule.id, false);
  });

  it('a transfer rule requires a distinct destination account, matching createTransaction', async () => {
    await expect(
      createRecurringRule({
        type: 'transfer',
        accountId,
        toAccountId: accountId,
        amountMinor: 1000,
        frequency: 'monthly',
        intervalCount: 1,
        nextRunDate: '2026-01-01',
      })
    ).rejects.toThrow('same account');
  });

  it('archiving an account pauses the rules that post into it', async () => {
    const spare = await createAccount({ name: 'Old wallet', type: 'wallet', openingBalanceMinor: 0 });
    const rule = await createRecurringRule({
      type: 'expense',
      accountId: spare.id,
      categoryId: expenseCategoryId,
      amountMinor: 900,
      note: 'Archived Account Rule',
      frequency: 'monthly',
      intervalCount: 1,
      nextRunDate: '2034-01-01',
    });

    await archiveAccount(spare.id);
    await runDueRecurringRules('2034-03-01');

    const posted = (await listTransactions({ limit: 1000 })).filter(
      (t) => t.note === 'Archived Account Rule'
    );
    expect(posted).toHaveLength(0);
    const row = await mockTestDb.getFirstAsync<{ active: number }>(
      'SELECT active FROM recurring_rules WHERE id = ?',
      [rule.id]
    );
    expect(row?.active).toBe(0);
  });

  it('archiving a category pauses its rules, and unarchiving leaves them paused', async () => {
    const parent = await createCategory({ name: 'Gym', kind: 'expense' });
    const child = await createCategory({ name: 'Classes', kind: 'expense', parentId: parent.id });
    const base = {
      type: 'expense' as const,
      accountId,
      amountMinor: 700,
      note: 'Archived Category Rule',
      frequency: 'monthly' as const,
      intervalCount: 1,
      nextRunDate: '2035-01-01',
    };
    const rules = [
      await createRecurringRule({ ...base, categoryId: parent.id }),
      await createRecurringRule({ ...base, categoryId: child.id, postingMode: 'confirm' }),
    ];
    const activeFlags = async () =>
      (await listRecurringRules()).filter((r) => rules.some((x) => x.id === r.id)).map((r) => r.active);

    await archiveCategory(parent.id);
    expect(await activeFlags()).toEqual([false, false]);
    await runDueRecurringRules('2035-03-01');
    const posted = (await listTransactions({ limit: 1000 })).filter((t) => t.note === base.note);
    expect(posted).toHaveLength(0);
    await expect(setRecurringRuleActive(rules[0].id, true, '2035-03-01')).rejects.toThrow('Unarchive');
    await expect(createRecurringRule({ ...base, categoryId: child.id })).rejects.toThrow('Unarchive');

    await unarchiveCategory(child.id);
    expect(await activeFlags()).toEqual([false, false]);
    await setRecurringRuleActive(rules[0].id, true, '2035-03-01');
  });
});
