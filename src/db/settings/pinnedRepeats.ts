import { getDb } from '../client';
import { withSettingsLock } from '../settingsLock';

const PINNED_REPEATS_KEY = 'pinned_repeat_entries';
/** How many Log again entries can be held on top; pinning one more lets the oldest go. */
export const PINNED_REPEATS_KEPT = 10;

/** What makes a pinned entry: enough to log it again even after it has dropped out of the most repeated. */
export interface PinnedRepeat {
  type: 'expense' | 'income';
  accountId: string;
  categoryId: string;
  amountMinor: number;
  note: string;
}

/** One entry is one type, account, category and amount; the note is what it last said. */
export function repeatKey(entry: Omit<PinnedRepeat, 'note'>): string {
  return `${entry.type}:${entry.accountId}:${entry.categoryId}:${entry.amountMinor}`;
}

function isPinned(value: unknown): value is PinnedRepeat {
  const pin = value as Partial<PinnedRepeat> | null;
  return (
    !!pin &&
    (pin.type === 'expense' || pin.type === 'income') &&
    typeof pin.accountId === 'string' &&
    typeof pin.categoryId === 'string' &&
    Number.isInteger(pin.amountMinor) &&
    Number(pin.amountMinor) > 0 &&
    typeof pin.note === 'string'
  );
}

/** The pinned Log again entries, the latest pin first. */
export async function getPinnedRepeats(): Promise<PinnedRepeat[]> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', [
    PINNED_REPEATS_KEY,
  ]);
  try {
    const parsed = row ? JSON.parse(row.value) : [];
    return Array.isArray(parsed) ? parsed.filter(isPinned) : [];
  } catch {
    return [];
  }
}

/** Pins or unpins one entry, and answers with the list as it now stands. */
export function setRepeatPinned(entry: PinnedRepeat, pinned: boolean): Promise<PinnedRepeat[]> {
  return withSettingsLock(async () => {
    const key = repeatKey(entry);
    const others = (await getPinnedRepeats()).filter((pin) => repeatKey(pin) !== key);
    const { type, accountId, categoryId, amountMinor, note } = entry;
    const next = pinned
      ? [{ type, accountId, categoryId, amountMinor, note }, ...others].slice(0, PINNED_REPEATS_KEPT)
      : others;
    const db = await getDb();
    await db.runAsync(
      `INSERT INTO settings (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      [PINNED_REPEATS_KEY, JSON.stringify(next)]
    );
    return next;
  });
}
