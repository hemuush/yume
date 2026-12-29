/**
 * Undo after Record, Skip and saving an edit, editing a Friends & family entry on both sides, and taking back an undo
 * of one: each brings the rows back exactly.
 */
import { createRealDataTestDb } from '@/test-support/realDataTestDb';

const mockTestDb = createRealDataTestDb();
jest.mock('@/db/client', () => ({ getDb: async () => mockTestDb }));
jest.mock('@/lib/notifications', () => ({ rebuildNotifications: async () => true }));

import { CREATE_TABLES_SQL } from '@/db/schema';
import {
  createAccount,
  createCategory,
  createTransaction,
  getTransactionById,
  setDayOrder,
  undoTransactionEdit,
  updateTransaction,
} from '@/db/ledger';
import {
  addLedgerEntry,
  createPerson,
  deleteLedgerEntry,
  getPersonLedger,
  listPeople,
  recordMoneyReceivedFromPerson,
  removePerson,
  restoreLedgerEntry,
  undoLedgerEntryEdit,
  undoPersonTransaction,
  updateLedgerEntry,
} from '@/db/people';
import { createRecurringRule, listRecurringRules } from '@/db/recurring';
import { changeNextOccurrence, undoOccurrenceChange } from '@/db/recurringOccurrence';
import { setDefaultCurrency } from '@/db/settings';
import { moveEntriesToAccount, undoBulkChange } from '@/db/bulkEntries';
import { getSplitParts, saveSplit, undoSplitEdit } from '@/db/splits';
import { expectRefund } from '@/db/refundTracking';
import type { RowSnapshot } from '@/db/undoSnapshot';

let bank: string;
let cash: string;
let food: string;
let shop: string;
let gift: string;

beforeAll(async () => {
  await mockTestDb.execAsync(CREATE_TABLES_SQL);
  await setDefaultCurrency('INR');
  bank = (await createAccount({ name: 'Bank', type: 'bank' })).id;
  cash = (await createAccount({ name: 'Cash', type: 'cash' })).id;
  food = (await createCategory({ name: 'Food', kind: 'expense' })).id;
  shop = (await createCategory({ name: 'Shop', kind: 'expense' })).id;
  gift = (await createCategory({ name: 'Friends', kind: 'income' })).id;
});

async function rows() {
  const out: unknown[] = [];
  for (const table of ['transactions', 'recurring_rules', 'person_ledger_entries'])
    out.push(await mockTestDb.getAllAsync(`SELECT * FROM ${table} ORDER BY id`));
  return JSON.stringify(out);
}

describe('a scheduled entry', () => {
  it('is exactly as it was after undoing Record, Skip or a one-off change, month end included', async () => {
    const { id } = await createRecurringRule({
      type: 'expense',
      accountId: bank,
      categoryId: food,
      amountMinor: 1000,
      frequency: 'monthly',
      intervalCount: 1,
      nextRunDate: '2026-01-31',
      endDate: '2026-03-31',
    });
    const rule = async () => (await listRecurringRules()).find((r) => r.id === id)!;
    const skip = async () => changeNextOccurrence(id, (await rule()).nextRunDate, { kind: 'skip' });
    const changes = [
      { kind: 'skip' as const },
      { kind: 'confirm' as const, date: '2026-02-02', amountMinor: 555 },
      { kind: 'change' as const, date: '2026-02-10', amountMinor: 900 },
    ];
    for (const change of changes) {
      const before = await rows();
      const undo = await changeNextOccurrence(id, '2026-01-31', change);
      expect(await rows()).not.toBe(before);
      await undoOccurrenceChange(undo);
      expect(await rows()).toBe(before);
    }
    const toFeb = await skip();
    await skip();
    await expect(undoOccurrenceChange(toFeb)).rejects.toThrow('changed since');
    const last = await skip();
    expect((await rule()).active).toBe(false);
    await undoOccurrenceChange(last);
    expect(await rule()).toMatchObject({ active: true, nextRunDate: '2026-03-31', anchorDay: 31 });
  });
});

describe('an edited entry', () => {
  it('gets every field back, and refuses once edited again', async () => {
    const { id } = await createTransaction({
      type: 'expense',
      accountId: bank,
      categoryId: food,
      amountMinor: 100,
      date: '2026-05-02',
      note: 'Tea',
      paymentMode: 'upi',
    });
    await setDayOrder('2026-05-02', [id]);
    const before = await rows();
    const opened = (await getTransactionById(id))!;
    const saved = await updateTransaction(id, {
      type: 'transfer',
      accountId: bank,
      toAccountId: cash,
      amountMinor: 200,
      date: '2026-05-03',
      paymentMode: null,
    });
    await undoTransactionEdit(opened, saved);
    expect(await rows()).toBe(before);
    const edit = { type: 'expense' as const, accountId: bank, categoryId: shop, date: '2026-05-02' };
    const one = await updateTransaction(id, { ...edit, amountMinor: 300 });
    await updateTransaction(id, { ...edit, amountMinor: 400 });
    await expect(undoTransactionEdit(opened, one)).rejects.toThrow('changed again');
  });

  it('comes back whole after being split', async () => {
    const { id } = await createTransaction({
      type: 'expense',
      accountId: bank,
      categoryId: food,
      amountMinor: 300,
      date: '2026-05-04',
    });
    const before = await rows();
    let replaced: RowSnapshot[] = [];
    const splitId = await saveSplit({
      replacesEntryId: id,
      accountId: bank,
      date: '2026-05-04',
      parts: [
        { categoryId: food, amountMinor: 100 },
        { categoryId: shop, amountMinor: 200 },
      ],
      onReplaced: (r) => (replaced = r),
    });
    await undoSplitEdit(splitId, replaced);
    expect(await rows()).toBe(before);
    await expect(undoSplitEdit(splitId, replaced)).rejects.toThrow('deleted since');
  });

  it('is not put back over a split part with a refund, or into a category that is gone', async () => {
    const old = (await createCategory({ name: 'Old shop', kind: 'expense' })).id;
    const { id } = await createTransaction({
      type: 'expense',
      accountId: bank,
      categoryId: old,
      amountMinor: 300,
      date: '2026-05-06',
    });
    let replaced: RowSnapshot[] = [];
    const splitId = await saveSplit({
      replacesEntryId: id,
      accountId: bank,
      date: '2026-05-06',
      parts: [
        { categoryId: food, amountMinor: 100 },
        { categoryId: shop, amountMinor: 200 },
      ],
      onReplaced: (r) => (replaced = r),
    });
    const [part] = await getSplitParts(splitId);
    await expectRefund(part.id, 100, null);
    let now = await rows();
    await expect(undoSplitEdit(splitId, replaced)).rejects.toThrow(/refund/);
    expect(await rows()).toBe(now);
    await mockTestDb.runAsync('DELETE FROM refund_expectations');
    await mockTestDb.runAsync('DELETE FROM categories WHERE id = ?', [old]);
    now = await rows();
    await expect(undoSplitEdit(splitId, replaced)).rejects.toThrow('category no longer exists');
    expect(await rows()).toBe(now);
  });

  it('is not put back over a later change to the split', async () => {
    const save = (splitId: string | null, foodMinor: number, onReplaced?: (r: RowSnapshot[]) => void) =>
      saveSplit({
        splitId,
        accountId: bank,
        date: '2026-05-05',
        parts: [
          { categoryId: food, amountMinor: foodMinor },
          { categoryId: shop, amountMinor: 50 },
        ],
        onReplaced,
      });
    const splitId = await save(null, 100);
    const original = await rows();
    let replaced: RowSnapshot[] = [];
    await save(splitId, 200, (r) => (replaced = r));
    const saved = await getSplitParts(splitId);
    const moved = await moveEntriesToAccount(
      saved.map((p) => p.id),
      cash
    );
    const now = await rows();
    await expect(undoSplitEdit(splitId, replaced, saved)).rejects.toThrow('changed again');
    expect(await rows()).toBe(now);
    await undoBulkChange(moved.undo);
    await undoSplitEdit(splitId, replaced, saved);
    expect(await rows()).toBe(original);
  });
});

describe('a Friends & family entry', () => {
  it('brings a removed person back when undoing its edit leaves money owed again', async () => {
    const person = await createPerson({ name: 'Farah' });
    await addLedgerEntry({ personId: person.id, amountMinor: 700, date: '2026-04-02' });
    await addLedgerEntry({ personId: person.id, amountMinor: -500, date: '2026-04-03' });
    const back = (await getPersonLedger(person.id)).find((e) => e.amountMinor < 0)!;
    const edit = await updateLedgerEntry(back.id, { amountMinor: 700, date: '2026-04-03', note: '' });
    await removePerson(person.id);
    expect((await listPeople()).some((p) => p.id === person.id)).toBe(false);
    await undoLedgerEntryEdit(edit);
    expect((await listPeople()).find((p) => p.id === person.id)?.balanceMinor).toBe(200);
    await mockTestDb.runAsync('DELETE FROM person_ledger_entries WHERE person_id = ?', [person.id]);
    await mockTestDb.runAsync('DELETE FROM people WHERE id = ?', [person.id]);
  });

  it('changes on both sides together, and back', async () => {
    const person = await createPerson({ name: 'Asha' });
    await recordMoneyReceivedFromPerson({
      personId: person.id,
      accountId: bank,
      categoryId: gift,
      amountMinor: 50_000,
      date: '2026-04-01',
      note: 'Rent',
    });
    await addLedgerEntry({ personId: person.id, amountMinor: 700, date: '2026-04-02' });
    const [iou, repaid] = await getPersonLedger(person.id);
    const before = await rows();
    const edit = await updateLedgerEntry(repaid.id, {
      amountMinor: 60_000,
      date: '2026-04-03',
      note: ' Rent share ',
    });
    expect((await getPersonLedger(person.id))[0]).toMatchObject({ amountMinor: -60_000, date: '2026-04-03' });
    expect(await getTransactionById(repaid.transactionId!)).toMatchObject({
      type: 'income',
      amountMinor: 60_000,
      date: '2026-04-03',
      note: 'Rent share',
    });
    expect((await listPeople()).find((p) => p.id === person.id)?.balanceMinor).toBe(700 - 60_000);
    await undoLedgerEntryEdit(edit);
    expect(await rows()).toBe(before);
    await undoLedgerEntryEdit(
      await updateLedgerEntry(iou.id, { amountMinor: 1, date: '2026-01-01', note: 'x' })
    );
    expect(await rows()).toBe(before);
    await expect(updateLedgerEntry(iou.id, { amountMinor: 0, date: '2026-01-01', note: '' })).rejects.toThrow(
      'valid amount'
    );

    // An older edit's Undo doesn't take a newer edit with it, and says so when the entry is gone.
    const older = await updateLedgerEntry(iou.id, { amountMinor: 1, date: '2026-01-01', note: 'x' });
    const newer = await updateLedgerEntry(iou.id, { amountMinor: 2, date: '2026-01-01', note: 'x' });
    await expect(undoLedgerEntryEdit(older)).rejects.toThrow('changed again');
    await undoLedgerEntryEdit(newer);
    const gone = await deleteLedgerEntry(iou.id);
    await expect(undoLedgerEntryEdit(older)).rejects.toThrow('deleted since');
    await restoreLedgerEntry(gone);
    await undoLedgerEntryEdit(older);
    expect(await rows()).toBe(before);

    // Undone from Activity, then put back.
    await restoreLedgerEntry(await undoPersonTransaction(repaid.transactionId!));
    expect(await rows()).toBe(before);
  });
});
