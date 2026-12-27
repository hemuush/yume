import { getDb } from '../client';

const DAILY_SPENDING_GOAL_KEY = 'daily_spending_goal_minor';
let cachedDailySpendingGoal: number | null | undefined; // undefined = not yet read; null = read, nothing stored (feature off)

/**
 * A single overall daily spending cap in minor units: one number, no per-category split, no rollover of an
 * unspent day (unlike Budgets). `null` = off; Home's "Today" strip renders only once it's set.
 */
export async function getDailySpendingGoal(): Promise<number | null> {
  if (cachedDailySpendingGoal !== undefined) return cachedDailySpendingGoal;
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', [
    DAILY_SPENDING_GOAL_KEY,
  ]);
  const stored = row ? Number(row.value) : null;
  // A damaged value ("abc") must read as "off", not NaN, which would show as a goal of "NaN".
  cachedDailySpendingGoal = stored !== null && Number.isFinite(stored) ? stored : null;
  return cachedDailySpendingGoal;
}

export async function setDailySpendingGoal(minor: number | null): Promise<void> {
  if (minor != null && (!Number.isSafeInteger(minor) || minor < 0)) {
    throw new Error('Enter a valid daily goal');
  }
  const db = await getDb();
  if (minor == null) {
    await db.runAsync('DELETE FROM settings WHERE key = ?', [DAILY_SPENDING_GOAL_KEY]);
  } else {
    await db.runAsync(
      `INSERT INTO settings (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      [DAILY_SPENDING_GOAL_KEY, String(minor)]
    );
  }
  cachedDailySpendingGoal = minor;
}

/** Forgets what was read (see resetSettingsCache). */
export function resetDailyGoalCache(): void {
  cachedDailySpendingGoal = undefined;
}
