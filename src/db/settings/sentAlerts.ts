import { getDb } from '../client';
import { withSettingsLock } from '../settingsLock';
import { toLocalIsoDate } from '@/lib/date';

const LAST_OVERSPEND_NOTIFIED_KEY = 'last_overspend_notified';
let cachedSpendSpikesSent: string[] | undefined;

/** Per-category/month spike keys already queued. Older installs stored only the last key as plain text. */
export async function getSpendSpikesSent(): Promise<string[]> {
  if (cachedSpendSpikesSent !== undefined) return cachedSpendSpikesSent;
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', [
    LAST_OVERSPEND_NOTIFIED_KEY,
  ]);
  let parsed: unknown = [];
  try {
    parsed = row ? JSON.parse(row.value) : [];
  } catch {
    parsed = row ? [row.value] : [];
  }
  cachedSpendSpikesSent = Array.isArray(parsed)
    ? parsed.filter((key): key is string => typeof key === 'string' && /:\d{4}-(0[1-9]|1[0-2])$/.test(key))
    : [];
  return cachedSpendSpikesSent;
}

export async function addSpendSpikeSent(key: string): Promise<void> {
  await withSettingsLock(async () => {
    const now = new Date();
    const months = [
      toLocalIsoDate(now).slice(0, 7),
      toLocalIsoDate(new Date(now.getFullYear(), now.getMonth() - 1, 1)).slice(0, 7),
    ];
    const next = [...new Set([...(await getSpendSpikesSent()), key])].filter((item) =>
      months.includes(item.slice(-7))
    );
    const db = await getDb();
    await db.runAsync(
      `INSERT INTO settings (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      [LAST_OVERSPEND_NOTIFIED_KEY, JSON.stringify(next)]
    );
    cachedSpendSpikesSent = next;
  });
}

/** Takes spikes back off the list: their alert was cancelled before it was shown. */
export async function removeSpendSpikesSent(keys: string[]): Promise<void> {
  await withSettingsLock(async () => {
    const current = await getSpendSpikesSent();
    const next = current.filter((key) => !keys.includes(key));
    if (next.length === current.length) return;
    const db = await getDb();
    await db.runAsync(
      `INSERT INTO settings (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      [LAST_OVERSPEND_NOTIFIED_KEY, JSON.stringify(next)]
    );
    cachedSpendSpikesSent = next;
  });
}

const MILESTONES_SEEN_KEY = 'milestones_seen';
const MILESTONES_KEPT = 200;
let cachedMilestonesSeen: string[] | undefined;

/** Keys of the goal and budget-month milestone notes already shown (see src/lib/milestones.ts), so each fires once. */
export async function getMilestonesSeen(): Promise<string[]> {
  if (cachedMilestonesSeen !== undefined) return cachedMilestonesSeen;
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', [
    MILESTONES_SEEN_KEY,
  ]);
  let keys: string[] = [];
  try {
    const parsed = row ? JSON.parse(row.value) : [];
    keys = Array.isArray(parsed) ? parsed.filter((k): k is string => typeof k === 'string') : [];
  } catch {
    keys = [];
  }
  cachedMilestonesSeen = keys;
  return keys;
}

export async function markMilestonesSeen(keys: string[]): Promise<void> {
  await withSettingsLock(async () => {
    const next = [...(await getMilestonesSeen()).filter((k) => !keys.includes(k)), ...keys].slice(
      -MILESTONES_KEPT
    );
    const db = await getDb();
    await db.runAsync(
      `INSERT INTO settings (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      [MILESTONES_SEEN_KEY, JSON.stringify(next)]
    );
    cachedMilestonesSeen = next;
  });
}

const BUDGET_NUDGES_SENT_KEY = 'budget_nudges_sent';
/** Only recent ones matter (they're per month); older keys are dropped so the list can't grow forever. */
const BUDGET_NUDGES_KEPT = 60;
let cachedBudgetNudgesSent: string[] | undefined;

/** "budgetId:YYYY-MM:level" keys for the budget notifications already sent (see dueBudgetNudge). */
export async function getBudgetNudgesSent(): Promise<string[]> {
  if (cachedBudgetNudgesSent !== undefined) return cachedBudgetNudgesSent;
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', [
    BUDGET_NUDGES_SENT_KEY,
  ]);
  let keys: string[] = [];
  try {
    const parsed = row ? JSON.parse(row.value) : [];
    keys = Array.isArray(parsed) ? parsed.filter((k): k is string => typeof k === 'string') : [];
  } catch {
    keys = [];
  }
  cachedBudgetNudgesSent = keys;
  return keys;
}

export async function addBudgetNudgesSent(keys: string[]): Promise<void> {
  await withSettingsLock(async () => {
    const next = [...(await getBudgetNudgesSent()).filter((k) => !keys.includes(k)), ...keys].slice(
      -BUDGET_NUDGES_KEPT
    );
    const db = await getDb();
    await db.runAsync(
      `INSERT INTO settings (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      [BUDGET_NUDGES_SENT_KEY, JSON.stringify(next)]
    );
    cachedBudgetNudgesSent = next;
  });
}

/** Takes alerts back off the list, so the budget can say it again this month. Resolves to the ones that were on it. */
export async function removeBudgetNudgesSent(keys: string[]): Promise<string[]> {
  let removed: string[] = [];
  await withSettingsLock(async () => {
    const current = await getBudgetNudgesSent();
    removed = current.filter((key) => keys.includes(key));
    if (removed.length === 0) return;
    const next = current.filter((key) => !keys.includes(key));
    const db = await getDb();
    await db.runAsync(
      `INSERT INTO settings (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      [BUDGET_NUDGES_SENT_KEY, JSON.stringify(next)]
    );
    cachedBudgetNudgesSent = next;
  });
  return removed;
}

/** Forgets what was read (see resetSettingsCache). */
export function resetSentAlertsCache(): void {
  cachedSpendSpikesSent = undefined;
  cachedMilestonesSeen = undefined;
  cachedBudgetNudgesSent = undefined;
}
