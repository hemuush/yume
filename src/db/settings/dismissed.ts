import { getDb } from '../client';
import { withSettingsLock } from '../settingsLock';

const NEEDS_YOU_DISMISSED_KEY = 'needs_you_dismissed';
/** Keys carry their own situation (see needsYou.ts), so old ones simply stop matching; keep only recent ones. */
const NEEDS_YOU_DISMISSED_KEPT = 100;

/** Needs you items dismissed with ✕ — hidden until their situation changes. */
export async function getNeedsYouDismissed(): Promise<string[]> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', [
    NEEDS_YOU_DISMISSED_KEY,
  ]);
  try {
    const parsed = row ? JSON.parse(row.value) : [];
    return Array.isArray(parsed) ? parsed.filter((k): k is string => typeof k === 'string') : [];
  } catch {
    return [];
  }
}

export async function setNeedsYouDismissed(keys: string[]): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    [NEEDS_YOU_DISMISSED_KEY, JSON.stringify([...new Set(keys)].slice(-NEEDS_YOU_DISMISSED_KEPT))]
  );
}

const HIDDEN_SUBSCRIPTION_SUGGESTIONS_KEY = 'hidden_subscription_suggestions';

/** Suggestions hidden with ✕: category/currency keys; legacy category-only keys still cover every currency. */
export async function getHiddenSubscriptionSuggestions(): Promise<string[]> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', [
    HIDDEN_SUBSCRIPTION_SUGGESTIONS_KEY,
  ]);
  try {
    const parsed = row ? JSON.parse(row.value) : [];
    return Array.isArray(parsed) ? parsed.filter((k): k is string => typeof k === 'string') : [];
  } catch {
    return [];
  }
}

async function setHiddenSubscriptionSuggestions(keys: string[]): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    [HIDDEN_SUBSCRIPTION_SUGGESTIONS_KEY, JSON.stringify([...new Set(keys)])]
  );
}

export async function hideSubscriptionSuggestion(key: string): Promise<void> {
  await withSettingsLock(async () => {
    await setHiddenSubscriptionSuggestions([...(await getHiddenSubscriptionSuggestions()), key]);
  });
}

/** Brings a hidden suggestion back — "Bring back" on it in Needs you. */
export async function unhideSubscriptionSuggestion(key: string): Promise<void> {
  await withSettingsLock(async () => {
    await setHiddenSubscriptionSuggestions(
      (await getHiddenSubscriptionSuggestions()).filter((k) => k !== key)
    );
  });
}

/**
 * Until when (ISO timestamp) Home's "set up backups" reminder stays hidden
 * after the user taps "Later" on it. Null when never snoozed.
 */
const BACKUP_NUDGE_SNOOZED_UNTIL_KEY = 'backup_nudge_snoozed_until';

export async function getBackupNudgeSnoozedUntil(): Promise<string | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', [
    BACKUP_NUDGE_SNOOZED_UNTIL_KEY,
  ]);
  return row?.value ?? null;
}

export async function setBackupNudgeSnoozedUntil(iso: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    [BACKUP_NUDGE_SNOOZED_UNTIL_KEY, iso]
  );
}
