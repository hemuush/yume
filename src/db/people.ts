import { found } from './found';
import { PersonLedgerEntryRow, PersonRow } from './rows';
import { getDb, AppDb } from './client';
import { newId } from '@/lib/id';
import { Person, PersonLedgerEntry } from '@/types';
import { checkOverspendForNewTransaction, assertValidTransactionInput } from './ledger';
import { rearmAfterDelete, rearmBudgetAlerts, recheckAfterUndo, recheckSpendAlerts } from './spendAlerts';
import { assertValidIsoDate } from '@/lib/date';
import { MAX_AMOUNT_MINOR } from '@/lib/amountLimits';
import { captureRow, restoreRows, RowSnapshot } from './undoSnapshot';
import { assertDefaultCurrencyAccount } from './currencyInvariant';
import { rebuildNotificationsAfterCommit } from './afterCommit';

function rowToPerson(row: PersonRow): Person {
  return {
    id: row.id,
    name: row.name,
    notes: row.notes,
    archived: !!row.archived,
    createdAt: row.created_at,
  };
}

function rowToEntry(row: PersonLedgerEntryRow & { currency?: string }): PersonLedgerEntry {
  return {
    id: row.id,
    personId: row.person_id,
    transactionId: row.transaction_id,
    amountMinor: row.amount_minor,
    date: row.date,
    note: row.note,
    createdAt: row.created_at,
    ...(row.currency ? { currency: row.currency } : {}),
  };
}

export interface PersonWithBalance extends Person {
  balanceMinor: number; // positive = they owe you, negative = you owe them
  lastActivityDate: string | null;
}

export async function listPeople(includeArchived = false): Promise<PersonWithBalance[]> {
  const db = await getDb();
  // One grouped query instead of one extra query per person (each a
  // separate trip through the app-wide statement queue).
  const rows = await db.getAllAsync<PersonRow & { balance_total: number | null; last_date: string | null }>(
    `SELECT p.*,
       (SELECT SUM(e.amount_minor) FROM person_ledger_entries e
        LEFT JOIN transactions t ON t.id = e.transaction_id
        LEFT JOIN accounts a ON a.id = t.account_id
        WHERE e.person_id = p.id AND (e.transaction_id IS NULL OR
          a.currency = COALESCE((SELECT value FROM settings WHERE key = 'default_currency'), 'INR'))) AS balance_total,
       (SELECT MAX(e.date) FROM person_ledger_entries e WHERE e.person_id = p.id) AS last_date
     FROM people p ${includeArchived ? '' : 'WHERE p.archived = 0'} ORDER BY p.created_at ASC`
  );
  return rows.map((row) => ({
    ...rowToPerson(row),
    balanceMinor: row.balance_total ?? 0,
    lastActivityDate: row.last_date ?? null,
  }));
}

export async function createPerson(input: { name: string; notes?: string }): Promise<Person> {
  if (!input.name.trim()) throw new Error('Person name is required');
  const db = await getDb();
  let created: Person | null = null;
  await db.withTransactionAsync(async (tx) => {
    // Two people with one name couldn't be told apart in Add's picker or on Friends & family.
    const clash = await tx.getFirstAsync<{ id: string }>(
      'SELECT id FROM people WHERE archived = 0 AND lower(trim(name)) = lower(trim(?)) LIMIT 1',
      [input.name]
    );
    if (clash) throw new Error(`${input.name.trim()} is already in Friends & family.`);
    // Adding a removed name again brings that person back with their history, not a second one.
    const removed = await tx.getFirstAsync<{ id: string }>(
      'SELECT id FROM people WHERE archived = 1 AND lower(trim(name)) = lower(trim(?)) LIMIT 1',
      [input.name]
    );
    const id = removed?.id ?? newId();
    if (removed) await tx.runAsync('UPDATE people SET archived = 0 WHERE id = ?', [id]);
    else
      await tx.runAsync('INSERT INTO people (id, name, notes) VALUES (?, ?, ?)', [
        id,
        input.name.trim(),
        input.notes ?? '',
      ]);
    const row = await tx.getFirstAsync<PersonRow>('SELECT * FROM people WHERE id = ?', [id]);
    created = rowToPerson(found(row, 'person'));
  });
  return found<Person>(created, 'person');
}

export async function renamePerson(personId: string, name: string): Promise<void> {
  if (!name.trim()) throw new Error('Person name is required');
  const db = await getDb();
  await db.withTransactionAsync(async (tx) => {
    const clash = await tx.getFirstAsync<{ id: string }>(
      'SELECT id FROM people WHERE archived = 0 AND id <> ? AND lower(trim(name)) = lower(trim(?)) LIMIT 1',
      [personId, name]
    );
    if (clash) throw new Error(`${name.trim()} is already in Friends & family.`);
    await tx.runAsync('UPDATE people SET name = ? WHERE id = ?', [name.trim(), personId]);
  });
  await rebuildNotificationsAfterCommit();
}

/**
 * Takes someone off Friends & family once nothing is owed in any currency. Only hides them: their entries,
 * linked transactions and loans all stay.
 */
export async function removePerson(personId: string): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async (tx) => {
    const open = await tx.getFirstAsync<{ currency: string }>(
      `SELECT COALESCE(a.currency, (SELECT value FROM settings WHERE key = 'default_currency'), 'INR') AS currency
       FROM person_ledger_entries e LEFT JOIN transactions t ON t.id = e.transaction_id
       LEFT JOIN accounts a ON a.id = t.account_id
       WHERE e.person_id = ? GROUP BY 1 HAVING SUM(e.amount_minor) <> 0 LIMIT 1`,
      [personId]
    );
    if (open) throw new Error('Settle up before removing them.');
    await tx.runAsync('UPDATE people SET archived = 1 WHERE id = ?', [personId]);
  });
}

/**
 * A removed person whose history changes so that something is owed again (an entry undone from Activity, say)
 * comes back to Friends & family: a hidden balance would be counted nowhere the user can see it.
 */
async function bringBackIfOwed(tx: AppDb, personId: string): Promise<void> {
  await tx.runAsync(
    `UPDATE people SET archived = 0 WHERE id = ? AND archived = 1 AND EXISTS (
       SELECT 1 FROM person_ledger_entries e LEFT JOIN transactions t ON t.id = e.transaction_id
       LEFT JOIN accounts a ON a.id = t.account_id WHERE e.person_id = people.id
       GROUP BY COALESCE(a.currency, (SELECT value FROM settings WHERE key = 'default_currency'), 'INR')
       HAVING SUM(e.amount_minor) <> 0)`,
    [personId]
  );
}

/** Undoes `removePerson`. */
export async function restorePerson(personId: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE people SET archived = 0 WHERE id = ?', [personId]);
}

export async function getPersonLedger(personId: string): Promise<PersonLedgerEntry[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<PersonLedgerEntryRow & { currency: string }>(
    `SELECT e.*, COALESCE(a.currency, (SELECT value FROM settings WHERE key = 'default_currency'), 'INR') AS currency
     FROM person_ledger_entries e LEFT JOIN transactions t ON t.id = e.transaction_id
     LEFT JOIN accounts a ON a.id = t.account_id
     WHERE e.person_id = ? ORDER BY e.date DESC, e.created_at DESC`,
    [personId]
  );
  return rows.map(rowToEntry);
}

/**
 * Records a plain IOU adjustment with no effect on any account balance (e.g. a friend owes you for a cash
 * payment made outside the app, or a debt was settled verbally).
 */
export async function addLedgerEntry(input: {
  personId: string;
  amountMinor: number;
  date: string;
  note?: string;
  transactionId?: string | null;
  afterWrite?: (tx: AppDb) => Promise<void>;
}): Promise<PersonLedgerEntry> {
  assertValidIsoDate(input.date);
  if (!Number.isSafeInteger(input.amountMinor) || input.amountMinor === 0) {
    throw new Error('Ledger amount must be a non-zero number');
  }
  const db = await getDb();
  const id = newId();
  let created: PersonLedgerEntry | null = null;
  await db.withTransactionAsync(async (tx) => {
    if (input.transactionId) {
      const linked = await tx.getFirstAsync<{ account_id: string }>(
        'SELECT account_id FROM transactions WHERE id = ?',
        [input.transactionId]
      );
      if (!linked) throw new Error('Linked entry not found');
      await assertDefaultCurrencyAccount(tx, linked.account_id, 'Friends & family entries');
    }
    await tx.runAsync(
      `INSERT INTO person_ledger_entries (id, person_id, transaction_id, amount_minor, date, note)
     VALUES (?, ?, ?, ?, ?, ?)`,
      [
        id,
        input.personId,
        input.transactionId ?? null,
        input.amountMinor,
        input.date,
        (input.note ?? '').trim(),
      ]
    );
    const row = await tx.getFirstAsync<PersonLedgerEntryRow>(
      'SELECT * FROM person_ledger_entries WHERE id = ?',
      [id]
    );
    created = rowToEntry(found(row, 'entry'));
    await input.afterWrite?.(tx);
  });
  return found<PersonLedgerEntry>(created, 'entry');
}

/**
 * Inserts the transaction + ledger pair on `tx` directly, not via createTransaction()/addLedgerEntry(): those
 * write through the outer queued `db` and would deadlock on this transaction. Validation mirrors theirs.
 */
async function insertPersonMoneyMovement(
  tx: AppDb,
  input: {
    type: 'income' | 'expense';
    personId: string;
    accountId: string;
    categoryId: string;
    amountMinor: number;
    date: string;
    note?: string;
    ledgerAmountMinor: number;
    afterWrite?: (tx: AppDb) => Promise<void>;
  }
): Promise<void> {
  await assertDefaultCurrencyAccount(tx, input.accountId, 'Friends & family entries');
  await assertValidTransactionInput(input, tx);
  const txId = newId();
  await tx.runAsync(
    `INSERT INTO transactions (id, type, account_id, category_id, amount_minor, date, note)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      txId,
      input.type,
      input.accountId,
      input.categoryId,
      input.amountMinor,
      input.date,
      (input.note ?? '').trim(),
    ]
  );
  await tx.runAsync(
    `INSERT INTO person_ledger_entries (id, person_id, transaction_id, amount_minor, date, note)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [newId(), input.personId, txId, input.ledgerAmountMinor, input.date, (input.note ?? '').trim()]
  );
  await input.afterWrite?.(tx);
}

/**
 * Money left one of your accounts to cover a friend's expense (or you lent cash): records the expense
 * transaction and the matching ledger entry (they owe you more) as one unit.
 */
export async function recordMoneyGivenToPerson(input: {
  personId: string;
  accountId: string;
  categoryId: string;
  amountMinor: number;
  date: string;
  note?: string;
  afterWrite?: (tx: AppDb) => Promise<void>;
}): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync((tx) =>
    insertPersonMoneyMovement(tx, { ...input, type: 'expense', ledgerAmountMinor: input.amountMinor })
  );
  // Same post-write check as any expense: a backdated entry must not trigger this month’s spend alerts.
  await checkOverspendForNewTransaction({ ...input, type: 'expense' });
}

/**
 * A friend paid you back (or gave you money): records the income
 * transaction AND the matching ledger entry (they now owe you less).
 */
export async function recordMoneyReceivedFromPerson(input: {
  personId: string;
  accountId: string;
  categoryId: string;
  amountMinor: number;
  date: string;
  note?: string;
  afterWrite?: (tx: AppDb) => Promise<void>;
}): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync((tx) =>
    insertPersonMoneyMovement(tx, { ...input, type: 'income', ledgerAmountMinor: -input.amountMinor })
  );
  await rebuildNotificationsAfterCommit();
}

/** What each edit left behind, by the rows its undo gets: an entry changed again since is not put back over that. */
const leftByEdit = new WeakMap<RowSnapshot[], string>();
const editedFields = (rows: (RowSnapshot | null)[]) =>
  JSON.stringify(rows.map((s) => s && [s.row.id, s.row.amount_minor, s.row.date, s.row.note]));

/** The linked entry can count in a budget or a spending jump, so an edit of it is checked as one made in Activity is. */
async function checkLinkedEdit(before: RowSnapshot[], after: RowSnapshot[]): Promise<void> {
  const was = before.find((s) => s.table === 'transactions');
  const now = after.find((s) => s.table === 'transactions');
  if (!was || !now) return;
  await rearmBudgetAlerts([was.row, now.row]);
  await recheckSpendAlerts([now.row]);
}

/** The same rows as they are now. */
async function captureAgain(tx: AppDb, rows: RowSnapshot[]): Promise<RowSnapshot[]> {
  const now: RowSnapshot[] = [];
  for (const { table, row } of rows) {
    const live = await captureRow(tx, table, String(row.id));
    if (!live) throw new Error('This entry was deleted since.');
    now.push(live);
  }
  return now;
}

/**
 * Changes an entry's amount, date and note, on both sides at once: the person's balance and, when it moved money, its
 * entry in the account. Which way the money went, the person and the account stay. Returns the rows as they were.
 */
export async function updateLedgerEntry(
  entryId: string,
  input: { amountMinor: number; date: string; note: string }
): Promise<RowSnapshot[]> {
  assertValidIsoDate(input.date);
  if (
    !Number.isSafeInteger(input.amountMinor) ||
    input.amountMinor <= 0 ||
    input.amountMinor > MAX_AMOUNT_MINOR
  )
    throw new Error('Enter a valid amount');
  const db = await getDb();
  const note = input.note.trim();
  const before: RowSnapshot[] = [];
  let after: RowSnapshot[] = [];
  await db.withTransactionAsync(async (tx) => {
    const entry = await captureRow(tx, 'person_ledger_entries', entryId);
    if (!entry) throw new Error('Entry not found');
    const linkedId = entry.row.transaction_id as string | null;
    const linked = linkedId ? await captureRow(tx, 'transactions', linkedId) : null;
    if (linkedId && linked) {
      await tx.runAsync(
        'UPDATE transactions SET amount_minor = ?, date = ?, note = ?, day_rank = CASE WHEN date = ? THEN day_rank END WHERE id = ?',
        [input.amountMinor, input.date, note, input.date, linkedId]
      );
      before.push(linked);
    }
    await tx.runAsync('UPDATE person_ledger_entries SET amount_minor = ?, date = ?, note = ? WHERE id = ?', [
      Number(entry.row.amount_minor) < 0 ? -input.amountMinor : input.amountMinor,
      input.date,
      note,
      entryId,
    ]);
    before.push(entry);
    after = await captureAgain(tx, before);
    await bringBackIfOwed(tx, String(entry.row.person_id));
  });
  leftByEdit.set(before, editedFields(after));
  await checkLinkedEdit(before, after);
  return before;
}

/** Undoes `updateLedgerEntry`: both rows get back the amount, date and note they had. */
export async function undoLedgerEntryEdit(before: RowSnapshot[]): Promise<void> {
  const db = await getDb();
  let edited: RowSnapshot[] = [];
  await db.withTransactionAsync(async (tx) => {
    edited = await captureAgain(tx, before);
    const left = leftByEdit.get(before);
    if (left !== undefined && left !== editedFields(edited))
      throw new Error('This entry has changed again since.');
    for (const { table, row } of before) {
      if (table === 'transactions')
        await tx.runAsync(
          'UPDATE transactions SET amount_minor = ?, date = ?, note = ?, day_rank = ? WHERE id = ?',
          [row.amount_minor, row.date, row.note, row.day_rank ?? null, row.id]
        );
      else {
        await tx.runAsync(
          'UPDATE person_ledger_entries SET amount_minor = ?, date = ?, note = ? WHERE id = ?',
          [row.amount_minor, row.date, row.note, row.id]
        );
        await bringBackIfOwed(tx, String(row.person_id));
      }
    }
  });
  await checkLinkedEdit(edited, before);
}

/**
 * Reverses recordMoneyGivenToPerson / recordMoneyReceivedFromPerson: deletes the ledger entry and its linked
 * transaction together. Returns both rows, for restoreLedgerEntry.
 */
export async function undoPersonTransaction(transactionId: string): Promise<RowSnapshot[]> {
  const db = await getDb();
  let snapshots: RowSnapshot[] = [];
  await db.withTransactionAsync(async (tx) => {
    // Looked up inside the transaction that deletes it, so a concurrent undo can't leave this one deleting a
    // transaction whose ledger entry it never saw.
    const entry = await tx.getFirstAsync<{ id: string }>(
      'SELECT id FROM person_ledger_entries WHERE transaction_id = ?',
      [transactionId]
    );
    // Any other transaction has its own undo or delete path, which this must not bypass.
    if (!entry) throw new Error('That isn’t a Friends & family entry');
    snapshots = await deleteLedgerEntryOn(tx, entry.id);
  });
  await rearmAfterDelete(snapshots, linkedRows(snapshots));
  await rebuildNotificationsAfterCommit();
  return snapshots;
}

/**
 * Deletes a ledger entry starting from the entry itself, which also covers "just adjust balance" entries with
 * no linked transaction (undoPersonTransaction can't address those). Used by the person's History list.
 */
export async function deleteLedgerEntry(entryId: string): Promise<RowSnapshot[]> {
  const db = await getDb();
  let snapshots: RowSnapshot[] = [];
  await db.withTransactionAsync(async (tx) => {
    snapshots = await deleteLedgerEntryOn(tx, entryId);
  });
  if (snapshots.some((s) => s.table === 'transactions')) {
    await rearmAfterDelete(snapshots, linkedRows(snapshots));
    await rebuildNotificationsAfterCommit();
  }
  return snapshots;
}

const linkedRows = (snapshots: RowSnapshot[]) =>
  snapshots.filter((s) => s.table === 'transactions').map((s) => s.row);

/** Snapshots are captured in the transaction that deletes the rows, so they are exactly what was removed. */
async function deleteLedgerEntryOn(tx: AppDb, entryId: string): Promise<RowSnapshot[]> {
  const entrySnapshot = await captureRow(tx, 'person_ledger_entries', entryId);
  if (!entrySnapshot) throw new Error('Entry not found');
  const linkedTxId = entrySnapshot.row.transaction_id as string | null;
  const txSnapshot = linkedTxId ? await captureRow(tx, 'transactions', linkedTxId) : null;
  await tx.runAsync('DELETE FROM person_ledger_entries WHERE id = ?', [entryId]);
  if (linkedTxId) {
    await tx.runAsync('DELETE FROM transactions WHERE id = ?', [linkedTxId]);
  }
  await bringBackIfOwed(tx, String(entrySnapshot.row.person_id));
  // Transaction first (if any) — the entry's own `transaction_id` foreign
  // key needs it to already exist.
  return txSnapshot ? [txSnapshot, entrySnapshot] : [entrySnapshot];
}

/** Undoes `deleteLedgerEntry` — re-inserts the entry (and its linked transaction, if it had one), in the same order they were captured. */
export async function restoreLedgerEntry(snapshots: RowSnapshot[]): Promise<void> {
  const db = await getDb();
  // One transaction: a failure on any row puts nothing back, not a ledger entry without its transaction.
  await db.withTransactionAsync(async (tx) => {
    await restoreRows(tx, snapshots);
    const entry = snapshots.find((s) => s.table === 'person_ledger_entries');
    if (entry) await bringBackIfOwed(tx, String(entry.row.person_id));
  });
  const entries = linkedRows(snapshots);
  if (entries.length > 0) await recheckAfterUndo(snapshots, entries);
}
