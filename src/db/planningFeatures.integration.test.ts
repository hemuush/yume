import { createRealDataTestDb } from '@/test-support/realDataTestDb';
const mockTestDb = createRealDataTestDb();
jest.mock('@/db/client', () => ({ getDb: async () => mockTestDb }));
jest.mock('@/lib/notifications', () => ({ rebuildNotifications: async () => {} }));
import { getPeriodSummary, getStillToPayThisMonth } from './reports';
import { CREATE_TABLES_SQL } from './schema';
import { createAccount, createCategory, listTransactions, createTransaction } from './ledger';
import {
  createRecurringRule,
  listRecurringRules,
  runDueRecurringRules,
  setRecurringRuleActive,
  updateRecurringRule,
} from './recurring';
import { changeNextOccurrence } from './recurringOccurrence';
import { createSavingsGoal, contributeToGoal, deleteSavingsGoal } from './savingsGoals';
import { listGoalActivity } from './goalHistory';
import { buildBackupSnapshot, restoreFromSnapshot } from '@/lib/backup';

let accountId: string;
let categoryId: string;
beforeAll(async () => {
  await mockTestDb.execAsync(CREATE_TABLES_SQL);
  accountId = (
    await createAccount({ name: 'Bank', type: 'bank', currency: 'INR', openingBalanceMinor: 1000000 })
  ).id;
  categoryId = (await createCategory({ name: 'Bills', kind: 'expense' })).id;
});
const ruleInput = () => ({
  type: 'expense' as const,
  accountId,
  categoryId,
  amountMinor: 10000,
  frequency: 'monthly' as const,
  intervalCount: 1,
  nextRunDate: '2026-01-31',
});
it('posts a changed amount once and returns to the original monthly anchor', async () => {
  const rule = await createRecurringRule(ruleInput());
  await changeNextOccurrence(rule.id, rule.nextRunDate, {
    kind: 'change',
    date: '2026-02-02',
    amountMinor: 15000,
  });
  await runDueRecurringRules('2026-02-28');
  const entries = (await listTransactions({ limit: 100 })).filter(
    (t) => t.date === '2026-02-02' || t.date === '2026-02-28'
  );
  expect(entries.map((t) => t.amountMinor).sort((a, b) => a - b)).toEqual([10000, 15000]);
  expect((await listRecurringRules()).find((r) => r.id === rule.id)).toMatchObject({
    nextRunDate: '2026-03-31',
    nextAmountMinor: null,
    scheduledDate: null,
  });
});
it('keeps confirm-first entries out of automatic posting and rejects a repeated confirmation', async () => {
  const rule = await createRecurringRule({ ...ruleInput(), postingMode: 'confirm' });
  const before = (await listTransactions({ limit: 100 })).length;
  await runDueRecurringRules('2026-01-31');
  expect((await listTransactions({ limit: 100 })).length).toBe(before);
  await changeNextOccurrence(rule.id, rule.nextRunDate, {
    kind: 'confirm',
    date: '2026-01-31',
    amountMinor: 9000,
  });
  await expect(
    changeNextOccurrence(rule.id, rule.nextRunDate, {
      kind: 'confirm',
      date: '2026-01-31',
      amountMinor: 9000,
    })
  ).rejects.toThrow('changed');
  expect((await listTransactions({ limit: 100 })).length).toBe(before + 1);
});
it('skips without a ledger entry and preserves one-off changes during a label edit', async () => {
  const rule = await createRecurringRule({ ...ruleInput(), postingMode: 'confirm' });
  await changeNextOccurrence(rule.id, rule.nextRunDate, {
    kind: 'change',
    date: '2026-02-01',
    amountMinor: 12000,
  });
  const edited = await updateRecurringRule(rule.id, {
    ...ruleInput(),
    nextRunDate: '2026-02-01',
    note: 'Edited',
  });
  expect(edited).toMatchObject({
    nextAmountMinor: 12000,
    scheduledDate: '2026-01-31',
    postingMode: 'confirm',
  });
  const before = (await listTransactions({ limit: 100 })).length;
  await changeNextOccurrence(rule.id, edited.nextRunDate, { kind: 'skip' });
  expect((await listTransactions({ limit: 100 })).length).toBe(before);
  expect((await listRecurringRules()).find((r) => r.id === rule.id)?.nextRunDate).toBe('2026-02-28');
});
it('keeps no one-off amount for a date-only postponement, so a later amount edit applies to it', async () => {
  const rule = await createRecurringRule({ ...ruleInput(), postingMode: 'confirm' });
  await changeNextOccurrence(rule.id, rule.nextRunDate, {
    kind: 'change',
    date: '2026-02-03',
    amountMinor: rule.amountMinor,
  });
  expect((await listRecurringRules()).find((r) => r.id === rule.id)).toMatchObject({
    nextRunDate: '2026-02-03',
    nextAmountMinor: null,
    scheduledDate: '2026-01-31',
  });
  const edited = await updateRecurringRule(rule.id, {
    ...ruleInput(),
    amountMinor: 20000,
    nextRunDate: '2026-02-03',
  });
  expect(edited).toMatchObject({ amountMinor: 20000, nextAmountMinor: null, scheduledDate: '2026-01-31' });
});
it('steps a rule with no saved day from the date it was due on, not the postponed one', async () => {
  const postponed = async (note: string) => {
    const rule = await createRecurringRule({ ...ruleInput(), note });
    await mockTestDb.runAsync('UPDATE recurring_rules SET anchor_day = NULL WHERE id = ?', [rule.id]);
    await changeNextOccurrence(rule.id, rule.nextRunDate, {
      kind: 'change',
      date: '2026-02-02',
      amountMinor: rule.amountMinor,
    });
    return rule.id;
  };
  const nextOf = async (id: string) => (await listRecurringRules()).find((r) => r.id === id)?.nextRunDate;

  const posted = await postponed('Posted');
  await runDueRecurringRules('2026-02-02');
  expect(await nextOf(posted)).toBe('2026-02-28');

  const resumed = await postponed('Resumed');
  await setRecurringRuleActive(resumed, false);
  await setRecurringRuleActive(resumed, true, '2026-02-10');
  expect(await nextOf(resumed)).toBe('2026-02-28');

  const edited = await postponed('Edited');
  expect(
    await updateRecurringRule(edited, { ...ruleInput(), nextRunDate: '2026-02-02', note: 'New note' })
  ).toMatchObject({ anchorDay: 31, scheduledDate: '2026-01-31' });
});
it('counts a postponed rule with no saved day on its real day in what is still to pay', async () => {
  await mockTestDb.runAsync('UPDATE recurring_rules SET active = 0');
  const rule = await createRecurringRule({ ...ruleInput(), nextRunDate: '2026-05-31' });
  await mockTestDb.runAsync(
    "UPDATE recurring_rules SET anchor_day = NULL, scheduled_date = '2026-05-31', next_run_date = '2026-06-02' WHERE id = ?",
    [rule.id]
  );
  // 2 June (moved from 31 May) is not recorded yet; the June run follows on the 30th, not on 2 July.
  expect(await getStillToPayThisMonth('2026-06-10')).toBe(2 * 10000);
});
it('rejects postponement into the next cycle without changing the rule', async () => {
  const rule = await createRecurringRule(ruleInput());
  await expect(
    changeNextOccurrence(rule.id, rule.nextRunDate, {
      kind: 'change',
      date: '2026-03-01',
      amountMinor: 10000,
    })
  ).rejects.toThrow('within this cycle');
  expect((await listRecurringRules()).find((r) => r.id === rule.id)?.nextRunDate).toBe(rule.nextRunDate);
});
it('records manual progress atomically, preserves history at zero and round-trips a backup', async () => {
  const goal = await createSavingsGoal({
    name: 'Trip',
    targetAmountMinor: 100000,
    targetDate: null,
    linkedAccountId: null,
  });
  await contributeToGoal(goal.id, 50000);
  await contributeToGoal(goal.id, -50000);
  await expect(contributeToGoal(goal.id, -1)).rejects.toThrow();
  expect((await listGoalActivity(goal.id)).map((r) => r.balance_after_minor)).toEqual([0, 50000]);
  await expect(deleteSavingsGoal(goal.id)).rejects.toThrow('history');
  const backup = await buildBackupSnapshot();
  expect(backup.formatVersion).toBe(7);
  expect(backup.tables.goal_activity).toHaveLength(2);
  await restoreFromSnapshot(backup);
  expect(await listGoalActivity(goal.id)).toHaveLength(2);
});
it('keeps the payment method saved with an entry, and nets its refund off spending', async () => {
  await createTransaction({
    type: 'expense',
    accountId,
    categoryId,
    amountMinor: 5000,
    date: '2026-09-01',
    paymentMode: 'upi',
  });
  await createTransaction({
    type: 'income',
    isRefund: true,
    accountId,
    categoryId,
    amountMinor: 1000,
    date: '2026-09-02',
    paymentMode: 'upi',
  });
  const summary = await getPeriodSummary({ start: '2026-09-01', end: '2026-09-30' });
  expect(summary.expenseMinor).toBe(4000);
  const stored = await listTransactions({ fromDate: '2026-09-01', toDate: '2026-09-30' });
  expect(stored.map((t) => t.paymentMode)).toEqual(['upi', 'upi']);
});

it('paginates journal changes made in the same second without duplicates', async () => {
  const goal = await createSavingsGoal({
    name: 'History',
    targetAmountMinor: 100000,
    targetDate: null,
    linkedAccountId: null,
  });
  for (let i = 0; i < 25; i++) await contributeToGoal(goal.id, 100);
  const first = await listGoalActivity(goal.id);
  const second = await listGoalActivity(goal.id, first.at(-1)!.sequence);
  expect(first).toHaveLength(20);
  expect(second).toHaveLength(5);
  expect(new Set([...first, ...second].map((r) => r.id)).size).toBe(25);
});
it('rejects invalid restored journal rows before changing the ledger', async () => {
  const snapshot = await buildBackupSnapshot();
  const malformed = {
    ...snapshot,
    tables: {
      ...snapshot.tables,
      goal_activity: [{ ...snapshot.tables.goal_activity[0], goal_id: 'missing' }],
    },
  };
  const before = await listTransactions({ limit: 100 });
  await expect(restoreFromSnapshot(malformed)).rejects.toThrow('history');
  expect(await listTransactions({ limit: 100 })).toEqual(before);
});
it('restores old backups with automatic posting and no invented history', async () => {
  const snapshot = await buildBackupSnapshot();
  const legacy = { ...snapshot, formatVersion: 3, tables: { ...snapshot.tables } };
  delete legacy.tables.goal_activity;
  legacy.tables.recurring_rules = legacy.tables.recurring_rules.map((row) => {
    const copy = { ...row };
    delete copy.posting_mode;
    delete copy.next_amount_minor;
    delete copy.scheduled_date;
    return copy;
  });
  await restoreFromSnapshot(legacy);
  expect((await buildBackupSnapshot()).tables.goal_activity).toEqual([]);
  expect((await listRecurringRules()).every((r) => r.postingMode === 'automatic')).toBe(true);
});

it('keeps overdue confirm-first bills inside remaining commitments until recorded', async () => {
  await mockTestDb.runAsync('UPDATE recurring_rules SET active = 0');
  await createRecurringRule({ ...ruleInput(), nextRunDate: '2026-10-01', postingMode: 'confirm' });
  expect(await getStillToPayThisMonth('2026-10-20')).toBe(10000);
});

it('counts every overdue confirm-first occurrence, with a one-off amount only on the next one', async () => {
  await mockTestDb.runAsync('UPDATE recurring_rules SET active = 0');
  const rule = await createRecurringRule({
    ...ruleInput(),
    nextRunDate: '2026-07-15',
    postingMode: 'confirm',
  });
  // 15 July, August and September are overdue; 15 October is ahead.
  expect(await getStillToPayThisMonth('2026-10-10')).toBe(4 * 10000);
  await changeNextOccurrence(rule.id, '2026-07-15', {
    kind: 'change',
    date: '2026-07-20',
    amountMinor: 12500,
  });
  expect(await getStillToPayThisMonth('2026-10-10')).toBe(4 * 10000 + 2500);
  await mockTestDb.runAsync("UPDATE recurring_rules SET end_date = '2026-08-31' WHERE id = ?", [rule.id]);
  expect(await getStillToPayThisMonth('2026-10-10')).toBe(2 * 10000 + 2500);
});

it('clears a one-off postponement when the regular cadence is changed', async () => {
  const rule = await createRecurringRule({ ...ruleInput(), postingMode: 'confirm' });
  await changeNextOccurrence(rule.id, rule.nextRunDate, {
    kind: 'change',
    date: '2026-02-02',
    amountMinor: 12000,
  });
  const updated = await updateRecurringRule(rule.id, {
    ...ruleInput(),
    frequency: 'daily',
    nextRunDate: '2026-02-02',
  });
  expect(updated).toMatchObject({ scheduledDate: null, nextAmountMinor: null });
  await changeNextOccurrence(updated.id, updated.nextRunDate, { kind: 'skip' });
  expect((await listRecurringRules()).find((r) => r.id === updated.id)?.nextRunDate).toBe('2026-02-03');
});

it('rolls back goal progress if its journal cannot be saved', async () => {
  const goal = await createSavingsGoal({
    name: 'Atomic',
    targetAmountMinor: 100000,
    targetDate: null,
    linkedAccountId: null,
  });
  await mockTestDb.execAsync(
    "CREATE TRIGGER reject_goal_history BEFORE INSERT ON goal_activity BEGIN SELECT RAISE(ABORT, 'journal unavailable'); END;"
  );
  try {
    await expect(contributeToGoal(goal.id, 1000)).rejects.toThrow('journal unavailable');
  } finally {
    await mockTestDb.execAsync('DROP TRIGGER reject_goal_history');
  }
  expect(
    await mockTestDb.getFirstAsync('SELECT current_amount_minor FROM savings_goals WHERE id = ?', [goal.id])
  ).toEqual({ current_amount_minor: 0 });
  expect(await listGoalActivity(goal.id)).toEqual([]);
});
