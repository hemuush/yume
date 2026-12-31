import { getDb } from '../client';
import { FAMILY_NOTE_MAX, parseFamilySheetPrefs, type FamilySheetPrefs } from '@/lib/familySheetPrefs';

const FAMILY_SHEET_KEY = 'family_sheet';

/** What the family sheet includes, and its note. Kept with the other settings, so a backup carries it. */
export async function getFamilySheetPrefs(): Promise<FamilySheetPrefs> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', [
    FAMILY_SHEET_KEY,
  ]);
  return parseFamilySheetPrefs(row?.value);
}

export async function saveFamilySheetPrefs(prefs: FamilySheetPrefs): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    [FAMILY_SHEET_KEY, JSON.stringify({ ...prefs, note: prefs.note.slice(0, FAMILY_NOTE_MAX) })]
  );
}
