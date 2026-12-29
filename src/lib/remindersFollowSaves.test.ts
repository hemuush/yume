/**
 * Whatever is saved, the reminders already set say the same as ones worked out afresh: no bill of a card that is gone, no
 * amount from before the save. The phone may not open Yume again for weeks.
 */
import { createQueuedTestDb } from '@/test-support/realDataTestDb';

// One call at a time, as the app's own handle does (db/client.ts): a widget and the app share it.
const mockTestDb = createQueuedTestDb();
jest.mock('@/db/client', () => ({ getDb: async () => mockTestDb }));

import * as Notifications from 'expo-notifications';
import { CREATE_TABLES_SQL } from '@/db/schema';
import {
  createAccount,
  createCategory,
  createTransaction,
  deleteAccount,
  deleteTransaction,
  restoreAccount,
  restoreTransaction,
  updateAccount,
  updateTransaction,
  archiveAccount,
  unarchiveAccount,
  listAccounts,
  listTransactions,
  undoTransactionEdit,
} from '@/db/ledger';
import { restoreBalanceCorrection, setActualBalance, removeBalanceCorrection } from '@/db/balanceCorrections';
import { moveEntriesToAccount, undoBulkChange, deleteEntries } from '@/db/bulkEntries';
import { archiveCategory, unarchiveCategory, updateCategory } from '@/db/categories';
import {
  createLoan,
  deleteLoan,
  getLoanSchedule,
  payInstallment,
  restoreLoan,
  undoInstallmentPayment,
} from '@/db/loans';
import {
  recordMoneyGivenToPerson,
  recordMoneyReceivedFromPerson,
  createPerson,
  undoPersonTransaction,
  restoreLedgerEntry,
} from '@/db/people';
import { changeNextOccurrence, undoOccurrenceChange } from '@/db/recurringOccurrence';
import {
  createRecurringRule,
  deleteRecurringRule,
  restoreRecurringRule,
  setRecurringRuleActive,
  updateRecurringRule,
} from '@/db/recurring';
import { closeExpectedRefund, expectRefund, receiveRefund, undoRefundReceipt } from '@/db/refundTracking';
import { restoreDeletedEntry } from '@/db/recentlyDeleted';
import { deleteSplit, restoreSplit, saveSplit, undoSplitEdit } from '@/db/splits';
import type { RowSnapshot } from '@/db/undoSnapshot';
import { updateNotificationPrefs } from '@/db/settings';
import { rebuildNotifications } from './notifications';

const N = Notifications as jest.Mocked<typeof Notifications>;
const alarms = new Map<string, string>();
const settle = () => new Promise((r) => setTimeout(r, 5));

const wrong: string[] = [];
/** Notes in `wrong` when what is set after `save` differs from a fresh rebuild; resolves to what the save handed back. */
async function after<T>(what: string, save: () => Promise<T>): Promise<T> {
  const result = await save();
  await settle();
  const set = [...alarms].sort();
  await rebuildNotifications();
  const fresh = [...alarms].sort();
  if (JSON.stringify(set) !== JSON.stringify(fresh)) {
    const f = new Map(fresh);
    const s = new Map(set);
    const id = [...new Set([...f.keys(), ...s.keys()])].find((k) => f.get(k) !== s.get(k))!;
    wrong.push(`${what}\n   set:   ${s.get(id)}\n   fresh: ${f.get(id)}`);
  }
  return result;
}

beforeAll(async () => {
  jest.useFakeTimers({
    now: new Date(2026, 9, 20, 7),
    doNotFake: ['setTimeout', 'setInterval', 'setImmediate', 'queueMicrotask', 'nextTick'],
  });
  N.getPermissionsAsync.mockResolvedValue({ granted: true } as never);
});
beforeEach(() => {
  N.getPermissionsAsync.mockResolvedValue({ granted: true } as never);
  N.getAllScheduledNotificationsAsync.mockImplementation(
    async () => [...alarms.keys()].map((identifier) => ({ identifier, content: {}, trigger: null })) as never
  );
  N.cancelScheduledNotificationAsync.mockImplementation(async (id) => void alarms.delete(id));
  N.scheduleNotificationAsync.mockImplementation((async (r: {
    identifier: string;
    content: { title: string; body: string };
  }) => {
    alarms.set(r.identifier, `${r.content.title} | ${r.content.body}`);
    return r.identifier;
  }) as never);
});
afterAll(() => jest.useRealTimers());

it('every save leaves the reminders as a fresh rebuild would', async () => {
  await mockTestDb.execAsync(CREATE_TABLES_SQL);
  await updateNotificationPrefs({ recurringAlerts: true, refundAlerts: true });
  const bank = await createAccount({ name: 'Bank', type: 'bank', currency: 'INR', openingBalanceMinor: 1e8 });
  const food = await createCategory({ name: 'Food', kind: 'expense' });
  const home = await createCategory({ name: 'Housing', kind: 'expense' });
  const pay = await createCategory({ name: 'Pay', kind: 'income' });
  const cardInput = {
    name: 'Axis',
    type: 'credit_card' as const,
    currency: 'INR',
    statementDay: 12,
    dueDay: 2,
    openingBalanceMinor: -500000,
  };
  const spare = await after('add card', () => createAccount({ ...cardInput, name: 'Spare' }));
  const gone = await after('delete card', () => deleteAccount(spare.id));
  await after('undo delete card', () => restoreAccount(gone));
  await after('archive card', () => archiveAccount(spare.id));
  await after('unarchive card', () => unarchiveAccount(spare.id));
  await after('edit card', () => updateAccount(spare.id, { ...cardInput, name: 'Spare 2', dueDay: 5 }));
  const card = spare;
  const spend = (date: string, over = {}) =>
    createTransaction({
      type: 'expense',
      accountId: card.id,
      categoryId: food.id,
      amountMinor: 12300,
      date,
      note: 'x',
      ...over,
    });
  const old = await after('card spend last month', () => spend('2026-09-28'));
  const now = await after('card spend today', () => spend('2026-10-20'));
  await after('card spend before statement', () => spend('2026-10-10'));
  const snap = await after('delete old', () => deleteTransaction(old.id));
  await after('restore old', () => restoreTransaction(snap));
  await after('edit old', () =>
    updateTransaction(old.id, {
      type: 'expense',
      accountId: card.id,
      categoryId: food.id,
      amountMinor: 45600,
      date: '2026-09-28',
      note: 'x',
    })
  );
  const [asSaved] = (await listTransactions()).filter((t) => t.id === old.id);
  await after('undo edit', () => undoTransactionEdit(old, asSaved));
  await after('refund on card last month', () =>
    createTransaction({
      type: 'income',
      isRefund: true,
      accountId: card.id,
      categoryId: food.id,
      amountMinor: 100,
      date: '2026-09-29',
    })
  );
  const moved = await after('bulk move', () => moveEntriesToAccount([old.id], bank.id));
  await after('undo bulk', () => undoBulkChange(moved.undo));
  await after('bulk delete', () => deleteEntries([old.id]));
  await after('restore deleted', () => restoreDeletedEntry(old.id));
  const split = await after('split last month', () =>
    saveSplit({
      accountId: card.id,
      date: '2026-09-27',
      parts: [
        { categoryId: food.id, amountMinor: 1000 },
        { categoryId: home.id, amountMinor: 2000 },
      ],
    } as never)
  );
  let parts: RowSnapshot[] = [];
  await after('edit split', () =>
    saveSplit({
      onReplaced: (rows: RowSnapshot[]) => (parts = rows),
      splitId: split,
      accountId: card.id,
      date: '2026-09-27',
      parts: [
        { categoryId: food.id, amountMinor: 1000 },
        { categoryId: home.id, amountMinor: 9000 },
      ],
    } as never)
  );
  await after('undo split edit', () => undoSplitEdit(split, parts));
  const splits = await after('delete split', async () => {
    const id = (await mockTestDb.getFirstAsync<{ s: string }>(
      'SELECT split_id AS s FROM transactions WHERE split_id IS NOT NULL'
    ))!.s;
    return deleteSplit(id);
  });
  await after('restore split', () => restoreSplit(splits));
  const fix = await after('set card balance', () => setActualBalance(card.id, -900000));
  await after('remove correction', () => removeBalanceCorrection(fix.id));
  // Owing less than the entries say is a payment never recorded, so each of these changes what the bill's reminder asks.
  const asked = () => [...alarms.values()].join('\n');
  const owed = asked();
  const less = await after('set card balance to less owed', () => setActualBalance(card.id, -100000));
  expect(asked()).not.toBe(owed);
  const taken = await after('remove that correction', () => removeBalanceCorrection(less.id));
  expect(asked()).toBe(owed);
  await after('put that correction back', () => restoreBalanceCorrection(taken));
  expect(asked()).not.toBe(owed);
  await after('remove it again', () => removeBalanceCorrection(less.id));
  const friend = await createPerson({ name: 'Ravi' });
  await after('given on card last month', () =>
    recordMoneyGivenToPerson({
      personId: friend.id,
      personName: 'Ravi',
      accountId: card.id,
      categoryId: food.id,
      amountMinor: 7700,
      date: '2026-09-20',
    } as never)
  );
  const g = (await mockTestDb.getFirstAsync<{ t: string }>(
    'SELECT transaction_id AS t FROM person_ledger_entries'
  ))!.t;
  const gs = await after('undo given', () => undoPersonTransaction(g));
  await after('restore given', () => restoreLedgerEntry(gs));
  await after('received in card last month', () =>
    recordMoneyReceivedFromPerson({
      personId: friend.id,
      personName: 'Ravi',
      accountId: card.id,
      categoryId: pay.id,
      amountMinor: 700,
      date: '2026-09-20',
    } as never)
  );
  await after('pay card', () =>
    createTransaction({
      type: 'transfer',
      accountId: bank.id,
      toAccountId: card.id,
      amountMinor: 1000,
      date: '2026-10-19',
    })
  );

  // Scheduled
  const fund = await after('add fund', () =>
    createAccount({ name: 'Fund', type: 'savings', currency: 'INR', openingBalanceMinor: 0, tracked: true })
  );
  const sip = await after('add sip', () =>
    createRecurringRule({
      type: 'transfer',
      accountId: bank.id,
      toAccountId: fund.id,
      amountMinor: 1000,
      frequency: 'monthly',
      intervalCount: 1,
      nextRunDate: '2026-10-25',
    })
  );
  await after('rename fund', () =>
    updateAccount(fund.id, {
      name: 'Nifty',
      type: 'savings',
      openingBalanceMinor: 0,
      tracked: true,
    })
  );
  await after('rename bank', () =>
    updateAccount(bank.id, { name: 'HDFC', type: 'bank', openingBalanceMinor: 1e8 })
  );
  const maid = await after('add confirm', () =>
    createRecurringRule({
      type: 'expense',
      accountId: bank.id,
      categoryId: home.id,
      amountMinor: 1000,
      frequency: 'monthly',
      intervalCount: 1,
      nextRunDate: '2026-10-20',
      postingMode: 'confirm',
    })
  );
  const undoRec = await after('confirm', () =>
    changeNextOccurrence(maid.id, '2026-10-20', { kind: 'confirm', date: '2026-10-20', amountMinor: 1000 })
  );
  await after('undo confirm', () => undoOccurrenceChange(undoRec));
  const undoSkip = await after('skip', () => changeNextOccurrence(maid.id, '2026-10-20', { kind: 'skip' }));
  await after('undo skip', () => undoOccurrenceChange(undoSkip));
  await after('rename category', () =>
    updateCategory(home.id, { name: 'House', icon: 'home', color: '#ffffff' } as never)
  );
  await after('archive category', () => archiveCategory(home.id));
  await after('unarchive category', () => unarchiveCategory(home.id));
  await after('resume', () => setRecurringRuleActive(maid.id, true));
  await after('pause sip', () => setRecurringRuleActive(sip.id, false));
  await after('resume sip', () => setRecurringRuleActive(sip.id, true));
  await after('edit sip', () =>
    updateRecurringRule(sip.id, {
      type: 'transfer',
      accountId: bank.id,
      toAccountId: fund.id,
      amountMinor: 2000,
      frequency: 'monthly',
      intervalCount: 1,
      nextRunDate: '2026-10-26',
    })
  );
  const cut = await after('delete rule', () => deleteRecurringRule(sip.id));
  await after('restore rule', () => restoreRecurringRule(cut));

  // Loans
  const loan = await after('add loan', () =>
    createLoan({
      direction: 'borrowed',
      counterparty: 'SBI',
      principalMinor: 1e7,
      interestRateAnnualBp: 900,
      tenureMonths: 12,
      startDate: '2026-09-22',
    } as never)
  );
  const [first] = await getLoanSchedule(loan.id);
  await after('pay emi', () =>
    payInstallment(first.id, { accountId: bank.id, categoryId: home.id, paidDate: '2026-10-20' })
  );
  await after('undo emi', () => undoInstallmentPayment(first.id));
  await after('pay emi from card, dated last month', () =>
    payInstallment(first.id, { accountId: card.id, categoryId: home.id, paidDate: '2026-09-30' })
  );
  await after('undo that emi', () => undoInstallmentPayment(first.id));
  const ls = await after('delete loan', () => deleteLoan(loan.id));
  await after('restore loan', () => restoreLoan(ls));

  // Refunds
  await after('expect refund', () => expectRefund(now.id, 5000, '2026-10-24'));
  await after('receive refund', () =>
    receiveRefund(now.id, { accountId: card.id, amountMinor: 2000, date: '2026-10-20' } as never)
  );
  const rec = (await mockTestDb.getFirstAsync<{ id: string }>('SELECT id FROM refund_receipts'))!.id;
  await after('undo refund', () => undoRefundReceipt(rec));
  await after('rename purchase', () =>
    updateTransaction(now.id, {
      type: 'expense',
      accountId: card.id,
      categoryId: food.id,
      amountMinor: 12300,
      date: '2026-10-20',
      note: 'Shoes',
    })
  );
  await after('close refund', () => closeExpectedRefund(now.id));
  expect((await listAccounts()).length).toBe(3);
  expect(wrong).toEqual([]);
});
