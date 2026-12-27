import { getDb } from '../client';
import { isAppearancePreference, type AppearancePreference } from '@/theme/scheme';

const APPEARANCE_KEY = 'appearance';
let cachedAppearance: AppearancePreference | undefined; // undefined = not yet read

/**
 * Which colour mode the person chose: follow the phone (the default), or always light, or always dark. Anything
 * stored that is not one of those three (an older or damaged value) reads as "system".
 */
export async function getAppearance(): Promise<AppearancePreference> {
  if (cachedAppearance !== undefined) return cachedAppearance;
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', [
    APPEARANCE_KEY,
  ]);
  cachedAppearance = isAppearancePreference(row?.value) ? row.value : 'system';
  return cachedAppearance;
}

export function getCachedAppearance(): AppearancePreference {
  return cachedAppearance ?? 'system';
}

export async function setAppearance(preference: AppearancePreference): Promise<void> {
  if (!isAppearancePreference(preference)) throw new Error('Choose system, light or dark.');
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    [APPEARANCE_KEY, preference]
  );
  cachedAppearance = preference;
}

/** Forgets what was read (see resetSettingsCache). */
export function resetAppearanceCache(): void {
  cachedAppearance = undefined;
}
