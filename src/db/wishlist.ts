import { rebuildNotificationsAfterCommit } from './afterCommit';
import { validProductUrl } from '@/lib/productLink';
import { getDb, type AppDb } from './client';
import { newId } from '@/lib/id';
import { assertValidIsoDate, toLocalIsoDate } from '@/lib/date';
import { MAX_AMOUNT_MINOR } from '@/lib/amountLimits';
import { assertReservableAccount, changeReservationOn, reservationSummaryOn } from './goalReservations';
import { assertDefaultCurrencyAccount } from './currencyInvariant';
import {
  assertValidTransactionInput,
  insertTransactionRow,
  checkOverspendForNewTransaction,
  type CreateTransactionInput,
} from './transactions';

export interface WishDraft {
  name: string;
  price: number;
  target: string | null;
  reminder?: string | null;
  category: string | null;
  priority: 'high' | 'normal' | 'later';
  note: string;
  url: string;
  account: string | null;
  reserved: number;
}
export interface Wish extends WishDraft {
  id: string;
  revision: number;
  archived: number;
  purchase: string | null;
  actual: number | null;
  bought: string | null;
  paidFrom: string | null;
  /** When the linked expense went to Recently deleted; null if it is not there. */
  purchaseDeletedAt?: string | null;
}
const selectWish = `SELECT g.id,g.created_at createdAt,g.name,pref.reminder_date reminder,g.target_amount_minor price,g.target_date target,g.linked_account_id account,
 g.reserved_amount_minor reserved,g.archived,w.revision,w.priority,w.note,w.product_url url,w.category_id category,
 w.purchase_id purchase,t.amount_minor actual,t.date bought,a.name paidFrom,del.deleted_at purchaseDeletedAt
 FROM wishlist_items w JOIN savings_goals g ON g.id=w.goal_id
 LEFT JOIN wish_preferences pref ON pref.goal_id=g.id
 LEFT JOIN transactions t ON t.id=w.purchase_id AND t.type='expense'
 LEFT JOIN accounts a ON a.id=t.account_id
 LEFT JOIN deleted_entries del ON del.id=w.purchase_id`;

export async function listWishes() {
  return (await getDb()).getAllAsync<Wish>(
    selectWish +
      ` ORDER BY CASE w.priority WHEN 'high' THEN 0 WHEN 'normal' THEN 1 ELSE 2 END, pref.position IS NULL,pref.position,g.target_date IS NULL,g.target_date,g.created_at DESC,g.rowid DESC`
  );
}

async function current(tx: AppDb, item: Wish) {
  const live = await tx.getFirstAsync<Wish & { createdAt: string }>(selectWish + ' WHERE g.id=?', [item.id]);
  if (
    !live ||
    live.revision !== item.revision ||
    live.reserved !== item.reserved ||
    live.account !== item.account ||
    live.purchase !== item.purchase ||
    live.archived !== item.archived
  )
    throw new Error('This wish changed. Reopen it to see the latest details.');
  return live;
}
function checkPrice(value: number) {
  if (!Number.isSafeInteger(value) || value <= 0 || value > MAX_AMOUNT_MINOR)
    throw new Error('Enter a valid price.');
}
async function checkCategory(tx: AppDb, id: string) {
  if (
    !(await tx.getFirstAsync("SELECT id FROM categories WHERE id=? AND kind='expense' AND archived=0", [id]))
  )
    throw new Error('Choose an active expense category.');
}
async function release(tx: AppDb, w: Wish) {
  if (w.reserved) await changeReservationOn(tx, w.id, -w.reserved);
  await tx.runAsync('UPDATE savings_goals SET reserve_account=0,linked_account_id=NULL WHERE id=?', [w.id]);
}

export async function saveWish(d: WishDraft, previous?: Wish) {
  checkPrice(d.price);
  if (!d.name.trim()) throw new Error('Enter a name.');
  if (d.target) assertValidIsoDate(d.target);
  if (d.reminder) {
    assertValidIsoDate(d.reminder);
    if (d.reminder < toLocalIsoDate(new Date()) && d.reminder !== previous?.reminder)
      throw new Error('Choose a future reminder date.');
  }
  if (d.url.trim() && !validProductUrl(d.url.trim()))
    throw new Error('Use a product link starting with https://');
  if (
    !Number.isSafeInteger(d.reserved) ||
    d.reserved < 0 ||
    d.reserved > d.price ||
    (!d.account && d.reserved)
  )
    throw new Error('Set aside an amount between zero and the price from one account.');
  const id = previous?.id ?? newId();
  const db = await getDb();
  await db.withTransactionAsync(async (tx) => {
    const old = previous ? await current(tx, previous) : null;
    if (old?.purchase || old?.archived) throw new Error('Reopen this wish before editing.');
    if (d.category) await checkCategory(tx, d.category);
    if (old && old.account !== d.account) await release(tx, old);
    if (d.account) await assertReservableAccount(tx, d.account);
    if (!old) {
      await tx.runAsync('INSERT INTO savings_goals(id,name,target_amount_minor) VALUES(?,?,?)', [
        id,
        d.name.trim(),
        d.price,
      ]);
      await tx.runAsync("INSERT INTO wishlist_items(goal_id,priority) VALUES(?,'normal')", [id]);
    }
    await tx.runAsync(
      'UPDATE savings_goals SET name=?,target_amount_minor=?,target_date=?,linked_account_id=?,reserve_account=? WHERE id=?',
      [d.name.trim(), d.price, d.target, d.account, d.account ? 1 : 0, id]
    );
    if (!old || old.price !== d.price) {
      const day = toLocalIsoDate(new Date());
      if (old) {
        const created = new Date(
          old.createdAt.includes(' ') ? old.createdAt.replace(' ', 'T') + 'Z' : old.createdAt
        );
        await tx.runAsync(
          'INSERT OR IGNORE INTO wish_prices(goal_id,revision,price_minor,date) SELECT ?,0,?,? WHERE NOT EXISTS(SELECT 1 FROM wish_prices WHERE goal_id=?)',
          [id, old.price, Number.isFinite(created.getTime()) ? toLocalIsoDate(created) : day, id]
        );
      }
      await tx.runAsync('INSERT INTO wish_prices(goal_id,revision,price_minor,date) VALUES(?,?,?,?)', [
        id,
        (old?.revision ?? 0) + 1,
        d.price,
        day,
      ]);
    }
    await tx.runAsync(
      'INSERT INTO wish_preferences(goal_id,reminder_date) VALUES(?,?) ON CONFLICT(goal_id) DO UPDATE SET reminder_date=excluded.reminder_date',
      [id, d.reminder ?? null]
    );
    const delta = d.reserved - (old?.account === d.account ? old.reserved : 0);
    if (delta) await changeReservationOn(tx, id, delta);
    await tx.runAsync(
      'UPDATE wishlist_items SET category_id=?,priority=?,note=?,product_url=?,revision=revision+1 WHERE goal_id=?',
      [d.category, d.priority, d.note.trim(), d.url.trim(), id]
    );
  });
  if (previous?.reminder !== d.reminder && (previous?.reminder || d.reminder))
    await rebuildNotificationsAfterCommit();
  return id;
}

export async function wishPrices(id: string) {
  return (await getDb()).getAllAsync<{ date: string; price: number }>(
    'SELECT date,price_minor price FROM wish_prices WHERE goal_id=? ORDER BY revision DESC',
    [id]
  );
}

// Removing an idea frees its money. Restoring it never silently claims funds or modifies an expense.
export async function changeWishState(item: Wish, action: 'remove' | 'restore' | 'unlink' | 'delete') {
  const db = await getDb();
  await db.withTransactionAsync(async (tx) => {
    const w = await current(tx, item);
    if (action === 'delete') {
      if (!w.archived || w.reserved) throw new Error('Remove this wish before deleting it permanently.');
      // The wish and its history cascade from its private goal. Purchases stay in Activity.
      await tx.runAsync('DELETE FROM savings_goals WHERE id=? AND archived=1', [w.id]);
      return;
    }
    if ((action === 'restore') !== !!w.archived || (action === 'unlink' && !w.purchase))
      throw new Error('This action is no longer available.');
    await release(tx, w);
    await tx.runAsync('UPDATE wish_preferences SET reminder_date=NULL WHERE goal_id=?', [w.id]);
    await tx.runAsync('UPDATE savings_goals SET archived=? WHERE id=?', [action === 'remove' ? 1 : 0, w.id]);
    await tx.runAsync('UPDATE wishlist_items SET purchase_id=?,revision=revision+1 WHERE goal_id=?', [
      action === 'unlink' ? null : w.purchase,
      w.id,
    ]);
  });
  if (item.reminder) await rebuildNotificationsAfterCommit();
}

// The pluses let SQLite walk the entries newest first and stop at a page; through the split or loan index it would read
// the whole ledger, since nearly every entry has neither.
const eligible = ` FROM transactions t JOIN accounts a ON a.id=t.account_id
 JOIN categories c ON c.id=t.category_id
 WHERE t.type='expense' AND +t.split_id IS NULL AND +t.loan_id IS NULL AND t.loan_payment_id IS NULL
 AND NOT EXISTS(SELECT 1 FROM loan_payments p WHERE p.transaction_id=t.id)
 AND NOT EXISTS(SELECT 1 FROM person_ledger_entries p WHERE p.transaction_id=t.id)
 AND NOT EXISTS(SELECT 1 FROM wishlist_items w WHERE w.purchase_id=t.id)
 AND a.currency=COALESCE((SELECT value FROM settings WHERE key='default_currency'),'INR')`;
export interface PurchaseMatch {
  id: string;
  date: string;
  amount: number;
  account: string;
  label: string;
}
export type ExpenseCursor = { date: string; rowNumber: number };
export const EXPENSE_PAGE_SIZE = 12;
export async function purchaseMatches(before?: ExpenseCursor) {
  return (await getDb()).getAllAsync<PurchaseMatch & ExpenseCursor>(
    `SELECT t.id,t.rowid rowNumber,t.date,t.amount_minor amount,a.name account,COALESCE(NULLIF(t.note,''),c.name) label` +
      eligible +
      ' AND t.date<=?' +
      (before ? ' AND (t.date,t.rowid)<(?,?)' : '') +
      ' ORDER BY t.date DESC,t.rowid DESC LIMIT ?',
    [toLocalIsoDate(new Date()), ...(before ? [before.date, before.rowNumber] : []), EXPENSE_PAGE_SIZE + 1]
  );
}
export class MatchingExpense extends Error {
  constructor(readonly match: PurchaseMatch) {
    super(
      'An expense with this amount, date and account already exists. Link it or confirm a separate payment.'
    );
  }
}

type Purchase =
  | { existing: PurchaseMatch }
  | {
      account: string;
      category: string;
      amount: number;
      date: string;
      transfer: boolean;
      confirmedId?: string;
    };
export async function buyWish(item: Wish, payment: Purchase) {
  const db = await getDb();
  const created: CreateTransactionInput[] = [];
  await db.withTransactionAsync(async (tx) => {
    const w = await current(tx, item);
    if (w.archived || w.purchase) throw new Error('This wish is no longer open.');
    let purchaseId: string;
    if ('existing' in payment) {
      const m = payment.existing;
      if (
        !(await tx.getFirstAsync(
          'SELECT t.id' +
            eligible +
            ' AND t.id=? AND t.amount_minor=? AND t.date=? AND a.name=? AND t.date<=?',
          [m.id, m.amount, m.date, m.account, toLocalIsoDate(new Date())]
        ))
      )
        throw new Error('That expense changed or is already linked. Pick it again.');
      purchaseId = m.id;
      await release(tx, w);
    } else {
      const { account, category, amount, date, transfer } = payment;
      checkPrice(amount);
      assertValidIsoDate(date);
      if (date > toLocalIsoDate(new Date())) throw new Error('Choose today or an earlier purchase date.');
      const match = await tx.getFirstAsync<PurchaseMatch>(
        "SELECT t.id,t.date,t.amount_minor amount,a.name account,COALESCE(NULLIF(t.note,''),c.name) label" +
          eligible +
          ' AND t.account_id=? AND t.date=? AND t.amount_minor=? ORDER BY t.rowid DESC LIMIT 1',
        [account, date, amount]
      );
      if (match && match.id !== payment.confirmedId) throw new MatchingExpense(match);
      await checkCategory(tx, category);
      await assertDefaultCurrencyAccount(tx, account, 'Purchases');
      const payer = await tx.getFirstAsync<{ type: string }>(
        'SELECT type FROM accounts WHERE id=? AND archived=0',
        [account]
      );
      if (!payer || payer.type === 'savings') throw new Error('Choose a spending account.');
      await release(tx, w);
      if (transfer) {
        if (
          !w.account ||
          !w.reserved ||
          payer.type === 'credit_card' ||
          !(await tx.getFirstAsync(
            "SELECT id FROM accounts WHERE type='savings' AND tracked=0 AND archived=0 AND id=?",
            [w.account]
          ))
        )
          throw new Error('Choose a bank, cash or wallet account for the transfer.');
        const move: CreateTransactionInput = {
          type: 'transfer',
          accountId: w.account,
          toAccountId: account,
          amountMinor: Math.min(w.reserved, amount),
          date,
          note: w.name,
        };
        if ((await reservationSummaryOn(tx, w.account)).availableMinor < move.amountMinor)
          throw new Error('This transfer would use money reserved for another goal.');
        await assertValidTransactionInput(move, tx);
        await insertTransactionRow(tx, move);
        created.push(move);
      }
      const expense: CreateTransactionInput = {
        type: 'expense',
        accountId: account,
        categoryId: category,
        amountMinor: amount,
        date,
        note: w.name,
      };
      await assertValidTransactionInput(expense, tx);
      await tx.runAsync('UPDATE wishlist_items SET category_id=? WHERE goal_id=?', [category, w.id]);
      purchaseId = await insertTransactionRow(tx, expense);
      created.push(expense);
    }
    await tx.runAsync('UPDATE wish_preferences SET reminder_date=NULL WHERE goal_id=?', [w.id]);
    await tx.runAsync('UPDATE wishlist_items SET purchase_id=?,revision=revision+1 WHERE goal_id=?', [
      purchaseId,
      w.id,
    ]);
  });
  if (item.reminder) await rebuildNotificationsAfterCommit();
  for (const row of created) await checkOverspendForNewTransaction(row);
}

/** Save only the active order. A stale screen cannot overwrite someone else's changes. */
export async function orderWishes(ordered: Wish[]) {
  const db = await getDb();
  await db.withTransactionAsync(async (tx) => {
    const rows = await tx.getAllAsync<{ id: string; revision: number; position: number | null }>(
      'SELECT g.id,w.revision,p.position FROM wishlist_items w JOIN savings_goals g ON g.id=w.goal_id LEFT JOIN wish_preferences p ON p.goal_id=g.id WHERE g.archived=0 AND w.purchase_id IS NULL'
    );
    const versions = new Map(rows.map((r) => [r.id, r]));
    if (
      versions.size !== ordered.length ||
      new Set(ordered.map((w) => w.id)).size !== ordered.length ||
      ordered.some((w) => versions.get(w.id)?.revision !== w.revision)
    )
      throw new Error('Your wishlist changed. Reopen it before rearranging.');
    for (const [index, w] of ordered.entries()) {
      if (versions.get(w.id)?.position === index) continue;
      await tx.runAsync(
        'INSERT INTO wish_preferences(goal_id,position) VALUES(?,?) ON CONFLICT(goal_id) DO UPDATE SET position=excluded.position',
        [w.id, index]
      );
      await tx.runAsync('UPDATE wishlist_items SET revision=revision+1 WHERE goal_id=?', [w.id]);
    }
  });
}
