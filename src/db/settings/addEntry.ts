import { getDb } from '../client';

const ADD_STYLE_KEY = 'add_style';
/** How the + button adds an entry: the form (the default), or by typing a sentence in a chat. */
export type AddStyle = 'form' | 'chat';
let cachedAddStyle: AddStyle | undefined; // undefined = not yet read

/** Anything stored that is not "chat" (an older or damaged value) reads as the form. */
export async function getAddStyle(): Promise<AddStyle> {
  if (cachedAddStyle !== undefined) return cachedAddStyle;
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', [
    ADD_STYLE_KEY,
  ]);
  cachedAddStyle = row?.value === 'chat' ? 'chat' : 'form';
  return cachedAddStyle;
}

export async function setAddStyle(style: AddStyle): Promise<void> {
  if (style !== 'form' && style !== 'chat') throw new Error('Choose the form or the chat.');
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    [ADD_STYLE_KEY, style]
  );
  cachedAddStyle = style;
}

/**
 * Add Transaction's per-type pre-selection: the account (and transfer destination) and category last saved.
 * Ids only; Add ignores any that no longer resolve (deleted/archived, or a savings account for an expense).
 */
export interface AddDefaults {
  expense?: { accountId: string; categoryId: string | null };
  income?: { accountId: string; categoryId: string | null };
  transfer?: { accountId: string; toAccountId: string | null };
}

const ADD_DEFAULTS_KEY = 'add_defaults';

export async function getAddDefaults(): Promise<AddDefaults> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', [
    ADD_DEFAULTS_KEY,
  ]);
  if (!row) return {};
  try {
    const parsed = JSON.parse(row.value);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export async function setAddDefaults(defaults: AddDefaults): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    [ADD_DEFAULTS_KEY, JSON.stringify(defaults)]
  );
}

/** Forgets what was read (see resetSettingsCache). */
export function resetAddEntryCache(): void {
  cachedAddStyle = undefined;
}
