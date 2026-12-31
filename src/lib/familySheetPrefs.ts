/** The family sheet’s saved choices. No imports: the settings table reads this, and everything reads settings. */

export const FAMILY_NOTE_MAX = 1000;

export interface FamilySheetPrefs {
  have: boolean;
  owe: boolean;
  owed: boolean;
  amounts: boolean;
  note: string;
}

export const DEFAULT_FAMILY_SHEET: FamilySheetPrefs = {
  have: true,
  owe: true,
  owed: true,
  amounts: true,
  note: '',
};

/** The saved choices, or the defaults for anything missing or unreadable (the value can come from a backup file). */
export function parseFamilySheetPrefs(raw: string | null | undefined): FamilySheetPrefs {
  let saved: Partial<Record<keyof FamilySheetPrefs, unknown>> = {};
  try {
    const value: unknown = raw ? JSON.parse(raw) : null;
    if (value && typeof value === 'object') saved = value;
  } catch {
    // Unreadable: the defaults.
  }
  const flag = (value: unknown) => (typeof value === 'boolean' ? value : true);
  return {
    have: flag(saved.have),
    owe: flag(saved.owe),
    owed: flag(saved.owed),
    amounts: flag(saved.amounts),
    note: typeof saved.note === 'string' ? saved.note.slice(0, FAMILY_NOTE_MAX) : '',
  };
}
