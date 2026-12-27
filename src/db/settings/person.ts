import { getDb } from '../client';

const HAS_ONBOARDED_KEY = 'has_onboarded';

export async function getHasOnboarded(): Promise<boolean> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', [
    HAS_ONBOARDED_KEY,
  ]);
  return row?.value === '1';
}

export async function setHasOnboarded(value: boolean): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    [HAS_ONBOARDED_KEY, value ? '1' : '0']
  );
}

const NOTIFICATION_PERMISSION_ASKED_KEY = 'notification_permission_asked';

/** Whether Yume has already asked this phone for notification permission (it asks once, on its own). */
export async function getNotificationPermissionAsked(): Promise<boolean> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', [
    NOTIFICATION_PERMISSION_ASKED_KEY,
  ]);
  return row?.value === '1';
}

export async function setNotificationPermissionAsked(): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO settings (key, value) VALUES (?, '1')
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    [NOTIFICATION_PERMISSION_ASKED_KEY]
  );
}

const USER_NAME_KEY = 'user_name';
let cachedUserName: string | null | undefined; // undefined = not yet loaded, null = loaded but unset

export async function getUserName(): Promise<string | null> {
  if (cachedUserName !== undefined) return cachedUserName;
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', [
    USER_NAME_KEY,
  ]);
  cachedUserName = row?.value ?? null;
  return cachedUserName;
}

export async function setUserName(name: string): Promise<void> {
  const trimmed = name.trim();
  const db = await getDb();
  if (!trimmed) {
    await db.runAsync('DELETE FROM settings WHERE key = ?', [USER_NAME_KEY]);
    cachedUserName = null;
    return;
  }
  await db.runAsync(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    [USER_NAME_KEY, trimmed]
  );
  cachedUserName = trimmed;
}

/**
 * The year this install started, taken from the earliest `accounts.created_at` (no dedicated setting needed).
 */
export async function getMemberSinceYear(): Promise<number> {
  const db = await getDb();
  // Not `categories`: it has no `created_at` column, and the resulting throw failed Profile's whole
  // Promise.all (zero accounts/loans shown).
  const row = await db.getFirstAsync<{ earliest: string | null }>(
    'SELECT MIN(created_at) as earliest FROM accounts'
  );
  // `created_at` is SQLite `datetime('now')` format (space, not "T"): `new Date(...)` can yield Invalid Date
  // ("Member since NaN") on some engines, so just take the first 4 characters.
  const year = row?.earliest ? parseInt(row.earliest.slice(0, 4), 10) : NaN;
  return Number.isFinite(year) ? year : new Date().getFullYear();
}

/** Forgets what was read (see resetSettingsCache). */
export function resetPersonCache(): void {
  cachedUserName = undefined;
}
