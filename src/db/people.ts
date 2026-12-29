import { found } from './found';
import { PersonLedgerEntryRow, PersonRow } from './rows';
import { getDb, AppDb } from './client';
import { newId } from '@/lib/id';
import { Person, PersonLedgerEntry } from '@/types';
import { checkOverspendForNewTransaction, assertValidTransactionInput } from './ledger';
import { recheckSpendAlerts } from './spendAlerts';
import { assertValidIsoDate } from '@/lib/date';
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

/**
 * Reverses recordMoneyGivenToPerson / recordMoneyReceivedFromPerson: deletes the ledger entry and its linked
 * transaction together (editing would mean keeping amount and sign in sync by hand).
 */
export async function undoPersonTransaction(transactionId: string): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async (tx) => {
    // Looked up inside the transaction that deletes it, so a concurrent undo can't leave this one deleting a
    // transaction whose ledger entry it never saw.
    const entry = await tx.getFirstAsync<{ id: string; person_id: string }>(
      'SELECT id, person_id FROM person_ledger_entries WHERE transaction_id = ?',
      [transactionId]
    );
    // Any other transaction has its own undo or delete path, which this must not bypass.
    if (!entry) throw new Error('That isn’t a Friends & family entry');
    await tx.runAsync('DELETE FROM person_ledger_entries WHERE id = ?', [entry.id]);
    await tx.runAsync('DELETE FROM transactions WHERE id = ?', [transactionId]);
    await bringBackIfOwed(tx, entry.person_id);
  });
  await rebuildNotificationsAfterCommit();
}

/**
 * Deletes a ledger entry starting from the entry itself, which also covers "just adjust balance" entries with
 * no linked transaction (undoPersonTransaction can't address those). Used by the person's History list.
 */
export async function deleteLedgerEntry(entryId: string): Promise<RowSnapshot[]> {
  const db = await getDb();
  let snapshots: RowSnapshot[] = [];
  // Snapshots are captured in the transaction that deletes the rows, so they are exactly what was removed.
  await db.withTransactionAsync(async (tx) => {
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
    snapshots = txSnapshot ? [txSnapshot, entrySnapshot] : [entrySnapshot];
  });
  if (snapshots.some((s) => s.table === 'transactions')) await rebuildNotificationsAfterCommit();
  return snapshots;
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
  const entries = snapshots.filter((s) => s.table === 'transactions');
  if (entries.length > 0) await recheckSpendAlerts(entries.map((s) => s.row));
}
