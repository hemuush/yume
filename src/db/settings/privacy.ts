import { getDb } from '../client';

const APP_LOCK_ENABLED_KEY = 'app_lock_enabled';
let cachedAppLockEnabled: boolean | undefined;

export async function getAppLockEnabled(): Promise<boolean> {
  if (cachedAppLockEnabled !== undefined) return cachedAppLockEnabled;
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', [
    APP_LOCK_ENABLED_KEY,
  ]);
  cachedAppLockEnabled = row?.value === '1';
  return cachedAppLockEnabled;
}

export async function setAppLockEnabled(value: boolean): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    [APP_LOCK_ENABLED_KEY, value ? '1' : '0']
  );
  cachedAppLockEnabled = value;
}

const HIDE_SENSITIVE_AMOUNTS_KEY = 'hide_sensitive_amounts';
let cachedHideSensitiveAmounts: boolean | undefined;

/** Global "privacy mode" toggle — masks amounts for categories flagged `isSensitive` (Savings Deposit/Investments by default) wherever they'd otherwise show. Off by default: opt-in, same as app lock. */
export async function getHideSensitiveAmounts(): Promise<boolean> {
  if (cachedHideSensitiveAmounts !== undefined) return cachedHideSensitiveAmounts;
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', [
    HIDE_SENSITIVE_AMOUNTS_KEY,
  ]);
  cachedHideSensitiveAmounts = row?.value === '1';
  return cachedHideSensitiveAmounts;
}

export function getCachedHideSensitiveAmounts(): boolean {
  return cachedHideSensitiveAmounts ?? false;
}

/**
 * Saves the toggle. Queued private reminder content is refreshed by saveHideSensitiveAmounts (afterCommit.ts),
 * which this module cannot import: afterCommit needs the notification scheduler, which needs these settings.
 */
export async function setHideSensitiveAmounts(value: boolean): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    [HIDE_SENSITIVE_AMOUNTS_KEY, value ? '1' : '0']
  );
  cachedHideSensitiveAmounts = value;
}

let cachedHideWidgetValues: boolean | undefined;
/** Independent launcher privacy, off by default to preserve existing widgets. */
export async function getHideWidgetValues(): Promise<boolean> {
  if (cachedHideWidgetValues !== undefined) return cachedHideWidgetValues;
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', [
    'hide_widget_values',
  ]);
  cachedHideWidgetValues = row?.value === '1';
  return cachedHideWidgetValues;
}
export async function setHideWidgetValues(value: boolean): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'INSERT INTO settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value',
    ['hide_widget_values', value ? '1' : '0']
  );
  cachedHideWidgetValues = value;
}

/** Forgets what was read (see resetSettingsCache). */
export function resetPrivacyCache(): void {
  cachedAppLockEnabled = undefined;
  cachedHideSensitiveAmounts = undefined;
  cachedHideWidgetValues = undefined;
}
