import { recordGoalActivity } from './goalHistory';
import { found } from './found';
import { assertDefaultCurrencyAccount } from './currencyInvariant';
import { SavingsGoalRow } from './rows';
import { getDb } from './client';
import { newId } from '@/lib/id';
import { captureRow, restoreRow, RowSnapshot } from './undoSnapshot';
import { SavingsGoal } from '@/types';
import { assertValidIsoDate } from '@/lib/date';
import { goalColorAt, goalLook } from '@/lib/goalLook';
import { ledgerFlowSql, valuationAdjSql } from './valuationSql';
import {
  assertSingleFollower,
  followerIdSql,
  assertReservableAccount,
  changeReservationOn,
} from './goalReservations';

/**
 * Savings target, by hand (`current_amount_minor`, creates no transaction) or, with `track_account = 1`,
 * following the linked account’s balance after all reservations; reservations instead use an explicit
 * share in reserved_amount_minor. Manual progress is retained in either account mode.
 */

/** Reads SELECTed through GOAL_SELECT: the goal's row plus its account's balance when it follows one. */
const GOAL_SELECT = `
  SELECT g.*, EXISTS(SELECT 1 FROM goal_activity history WHERE history.goal_id = g.id) AS has_history,
    CASE WHEN g.track_account = 1 AND a.id IS NOT NULL THEN
      a.opening_balance_minor + ${ledgerFlowSql('a')} + ${valuationAdjSql('a')}
      - COALESCE((SELECT SUM(r.reserved_amount_minor) FROM savings_goals r
          WHERE r.reserve_account=1 AND r.linked_account_id=a.id),0)
    END AS account_balance_minor,
    CASE WHEN g.track_account=1 THEN (SELECT owner.name FROM savings_goals owner
       WHERE owner.id=${followerIdSql} AND owner.id!=g.id) END AS other_follower
  FROM savings_goals g
  LEFT JOIN accounts a ON a.id = g.linked_account_id
    AND a.currency = COALESCE((SELECT value FROM settings WHERE key = 'default_currency'), 'INR')`;

function rowToGoal(
  row: SavingsGoalRow & {
    account_balance_minor: number | null;
    has_history?: number;
    other_follower?: string | null;
  }
): SavingsGoal {
  const balance = row.account_balance_minor;
  const tracksAccount = !!row.track_account && row.linked_account_id != null && balance != null;
  return {
    id: row.id,
    ...(row.has_history ? { hasHistory: true } : {}),
    name: row.name,
    targetAmountMinor: row.target_amount_minor,
    currentAmountMinor: row.reserve_account
      ? (row.reserved_amount_minor ?? 0)
      : tracksAccount && balance != null
        ? row.other_follower != null || row.archived
          ? 0
          : Math.max(0, balance)
        : row.current_amount_minor,
    reservesAccount: !!row.reserve_account,
    reservedAmountMinor: row.reserved_amount_minor ?? 0,
    manualAmountMinor: row.current_amount_minor,
    targetDate: row.target_date,
    linkedAccountId: row.linked_account_id,
    tracksAccount,
    ...(row.other_follower != null ? { otherFollower: row.other_follower } : {}),
    noteToSelf: row.note_to_self,
    letterRevealed: !!row.letter_revealed,
    ...goalLook(row),
    archived: !!row.archived,
    createdAt: row.created_at,
  };
}

export async function listSavingsGoals(includeArchived = false): Promise<SavingsGoal[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<SavingsGoalRow & { account_balance_minor: number | null }>(
    `${GOAL_SELECT} WHERE NOT EXISTS (SELECT 1 FROM wishlist_items w WHERE w.goal_id = g.id)
     ${includeArchived ? '' : 'AND g.archived = 0'} ORDER BY g.created_at ASC`
  );
  return rows.map(rowToGoal);
}

interface SavingsGoalInput {
  name: string;
  targetAmountMinor: number;
  targetDate: string | null;
  linkedAccountId: string | null;
  /** Follow the linked account's balance instead of adding money by hand. Ignored without an account. */
  tracksAccount?: boolean;
  reservesAccount?: boolean;
  /** Only ever set at creation — see `SavingsGoal.noteToSelf`'s own comment. */
  noteToSelf?: string | null;
  /** The tile's look. Left out: a new goal is given one, an edited goal keeps its own. */
  icon?: string;
  color?: string;
}

function validateInput(input: SavingsGoalInput): void {
  if (input.reservesAccount && (!input.linkedAccountId || input.tracksAccount))
    throw new Error('Reservations need an account and can’t follow its whole balance.');
  if (input.targetDate) assertValidIsoDate(input.targetDate);
  if (!input.name.trim()) throw new Error('Goal name is required');
  if (!Number.isSafeInteger(input.targetAmountMinor) || input.targetAmountMinor <= 0) {
    throw new Error('Target amount must be a positive amount');
  }
}

const trackFlag = (input: SavingsGoalInput) => (input.tracksAccount && input.linkedAccountId ? 1 : 0);

export async function createSavingsGoal(input: SavingsGoalInput): Promise<SavingsGoal> {
  validateInput(input);
  const db = await getDb();
  const id = newId();
  let created: SavingsGoal | null = null;
  await db.withTransactionAsync(async (tx) => {
    if (input.linkedAccountId) await assertDefaultCurrencyAccount(tx, input.linkedAccountId, 'Goals');
    if (input.reservesAccount && input.linkedAccountId)
      await assertReservableAccount(tx, input.linkedAccountId);
    if (input.tracksAccount && input.linkedAccountId)
      await assertSingleFollower(tx, input.linkedAccountId, id);
    const others = await tx.getFirstAsync<{ n: number }>(
      `SELECT COUNT(*) n FROM savings_goals g
       WHERE NOT EXISTS (SELECT 1 FROM wishlist_items w WHERE w.goal_id = g.id)`
    );
    const look = goalLook({ ...input, color: input.color ?? goalColorAt(others?.n ?? 0) });
    await tx.runAsync(
      `INSERT INTO savings_goals (id, name, target_amount_minor, current_amount_minor, target_date, linked_account_id, note_to_self, letter_revealed, archived, track_account, reserve_account, icon, color)
     VALUES (?, ?, ?, 0, ?, ?, ?, 0, 0, ?, ?, ?, ?)`,
      [
        id,
        input.name.trim(),
        input.targetAmountMinor,
        input.targetDate,
        input.linkedAccountId,
        input.noteToSelf?.trim() || null,
        trackFlag(input),
        input.reservesAccount ? 1 : 0,
        look.icon,
        look.color,
      ]
    );
    const row = await tx.getFirstAsync<SavingsGoalRow & { account_balance_minor: number | null }>(
      `${GOAL_SELECT} WHERE g.id = ?`,
      [id]
    );
    created = rowToGoal(found(row, 'goal'));
  });
  return created!;
}

export async function updateSavingsGoal(id: string, input: SavingsGoalInput): Promise<void> {
  validateInput(input);
  const db = await getDb();
  await db.withTransactionAsync(async (tx) => {
    if (input.linkedAccountId) await assertDefaultCurrencyAccount(tx, input.linkedAccountId, 'Goals');
    if (input.reservesAccount && input.linkedAccountId)
      await assertReservableAccount(tx, input.linkedAccountId);
    if (input.tracksAccount && input.linkedAccountId)
      await assertSingleFollower(tx, input.linkedAccountId, id);
    const existing = await tx.getFirstAsync<{
      reserve_account: number;
      reserved_amount_minor: number;
      linked_account_id: string | null;
    }>('SELECT reserve_account, reserved_amount_minor, linked_account_id FROM savings_goals WHERE id = ?', [
      id,
    ]);
    if (!existing) throw new Error('This goal no longer exists');
    if (!input.reservesAccount) {
      const bill = await tx.getFirstAsync('SELECT rule_id FROM annual_bill_goals WHERE goal_id = ?', [id]);
      if (bill) throw new Error('Unlink the annual bill before changing this goal’s reservation mode.');
    }
    if (
      existing.reserve_account &&
      existing.reserved_amount_minor > 0 &&
      (!input.reservesAccount || input.linkedAccountId !== existing.linked_account_id)
    )
      throw new Error('Release this goal’s reservation before changing its account or tracking mode.');
    await tx.runAsync(
      `UPDATE savings_goals SET name = ?, target_amount_minor = ?, target_date = ?, linked_account_id = ?, track_account = ?, reserve_account = ?,
         icon = COALESCE(?, icon), color = COALESCE(?, color) WHERE id = ?`,
      [
        input.name.trim(),
        input.targetAmountMinor,
        input.targetDate,
        input.linkedAccountId,
        trackFlag(input),
        input.reservesAccount ? 1 : 0,
        input.icon ?? null,
        input.color ?? null,
        id,
      ]
    );
  });
}

/**
 * Adds (negative removes, to correct a mistake) money toward a goal. Cannot withdraw beyond the current balance; may exceed the target on
 * purpose (saving more than planned is valid; the UI caps the displayed percent).
 */
export async function contributeToGoal(id: string, deltaMinor: number): Promise<void> {
  if (!Number.isSafeInteger(deltaMinor) || deltaMinor === 0) {
    throw new Error('Enter an amount to add or remove');
  }
  const db = await getDb();
  await db.withTransactionAsync(async (tx) => {
    const existing = await tx.getFirstAsync<{
      id: string;
      track_account: number;
      reserve_account: number;
      linked_account_id: string | null;
      current_amount_minor: number;
      archived: number;
    }>(
      'SELECT id, track_account, reserve_account, linked_account_id, current_amount_minor, archived FROM savings_goals WHERE id = ?',
      [id]
    );
    if (!existing) throw new Error('This goal no longer exists');
    if (existing.reserve_account) {
      await changeReservationOn(tx, id, deltaMinor);
      return;
    }
    if (existing.archived) throw new Error('Unarchive this goal before changing its progress.');
    if (existing.track_account && existing.linked_account_id) {
      throw new Error('This goal follows its account’s balance. Move money into the account instead.');
    }
    const next = existing.current_amount_minor + deltaMinor;
    if (next < 0)
      throw new Error('The saved balance has changed. Withdraw no more than what is currently saved.');
    if (!Number.isSafeInteger(next)) throw new Error('The saved amount is too large to record accurately.');
    await tx.runAsync(
      'UPDATE savings_goals SET current_amount_minor = current_amount_minor + ? WHERE id = ?',
      [deltaMinor, id]
    );
    await recordGoalActivity(tx, id, deltaMinor, next, 'manual');
  });
}

/**
 * Flips `letter_revealed` to 1, once, after `contributeToGoal` when the caller (ContributeModal) sees the first
 * target crossing with a `noteToSelf`. That check is client-side (it holds the pre-contribution amount).
 */
export async function markGoalLetterRevealed(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE savings_goals SET letter_revealed = 1 WHERE id = ?', [id]);
}

export async function archiveSavingsGoal(id: string, releaseReservation = false): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async (tx) => {
    const goal = await tx.getFirstAsync<{ reserved_amount_minor: number }>(
      'SELECT reserved_amount_minor FROM savings_goals WHERE id = ?',
      [id]
    );
    if (!goal) throw new Error('This goal no longer exists.');
    await tx.runAsync(
      'UPDATE savings_goals SET archived = 1, reserved_amount_minor = CASE WHEN ? THEN 0 ELSE reserved_amount_minor END WHERE id = ?',
      [releaseReservation ? 1 : 0, id]
    );
    if (releaseReservation && goal.reserved_amount_minor)
      await recordGoalActivity(tx, id, -goal.reserved_amount_minor, 0, 'reservation');
  });
}

export async function unarchiveSavingsGoal(id: string): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async (tx) => {
    const goal = await tx.getFirstAsync<{ track_account: number; linked_account_id: string | null }>(
      'SELECT track_account, linked_account_id FROM savings_goals WHERE id = ?',
      [id]
    );
    if (goal?.track_account && goal.linked_account_id)
      await assertSingleFollower(tx, goal.linked_account_id, id);
    await tx.runAsync('UPDATE savings_goals SET archived = 0 WHERE id = ?', [id]);
  });
}

/**
 * Permanently removes a goal added by mistake or never funded; archive one with real progress instead (as
 * deleteAccount/deleteLoan/deleteCategory). Blocked once money has been added toward it.
 */
export async function deleteSavingsGoal(id: string): Promise<RowSnapshot> {
  const db = await getDb();
  let snapshot: RowSnapshot | null = null;
  // The "nothing saved yet" check, the capture and the delete share one transaction: a contribution landing
  // in between can't be deleted along with the goal.
  await db.withTransactionAsync(async (tx) => {
    const existing = await tx.getFirstAsync<{ current_amount_minor: number; reserved_amount_minor: number }>(
      'SELECT current_amount_minor, reserved_amount_minor FROM savings_goals WHERE id = ?',
      [id]
    );
    if (existing && (existing.current_amount_minor > 0 || existing.reserved_amount_minor > 0)) {
      throw new Error(
        'This goal already has money saved toward it. Archive it instead, so its progress stays intact.'
      );
    }
    if (await tx.getFirstAsync('SELECT id FROM goal_activity WHERE goal_id = ? LIMIT 1', [id]))
      throw new Error('This goal has progress history. Archive it to preserve that history.');
    const bill = await tx.getFirstAsync('SELECT rule_id FROM annual_bill_goals WHERE goal_id = ?', [id]);
    if (bill) throw new Error('Unlink this goal from its annual bill before deleting it.');
    const captured = await captureRow(tx, 'savings_goals', id);
    if (!captured) throw new Error('This goal is already deleted.');
    await tx.runAsync('DELETE FROM savings_goals WHERE id = ?', [id]);
    snapshot = captured;
  });
  return snapshot as unknown as RowSnapshot;
}

/** Undoes `deleteSavingsGoal` — re-inserts the exact row, never a fresh one. */
export async function restoreSavingsGoal(snapshot: RowSnapshot): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async (tx) => {
    const { track_account, archived, linked_account_id, id } = snapshot.row;
    if (track_account && !archived && typeof linked_account_id === 'string' && typeof id === 'string') {
      await assertSingleFollower(tx, linked_account_id, id);
    }
    await restoreRow(tx, snapshot);
  });
}
