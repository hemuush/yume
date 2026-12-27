import { getDb } from '../client';
import { withSettingsLock } from '../settingsLock';
import type { QueuedAlert, ScheduledReminder } from '@/lib/queuedAlert';

const ALERT_QUEUE_KEY = 'notification_alert_queue';
const SCHEDULED_REMINDERS_KEY = 'notification_scheduled_topics';

/** Device-local scheduling receipts, not a claim of OS presentation. Invalid/expired history is ignored. */
export async function getScheduledReminders(): Promise<ScheduledReminder[]> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', [
    SCHEDULED_REMINDERS_KEY,
  ]);
  try {
    const parsed: unknown = row ? JSON.parse(row.value) : [];
    const cutoff = Date.now() - 14 * 86400000;
    return Array.isArray(parsed)
      ? parsed.filter(
          (item): item is ScheduledReminder =>
            !!item &&
            typeof item.key === 'string' &&
            typeof item.at === 'string' &&
            new Date(item.at).getTime() >= cutoff
        )
      : [];
  } catch {
    return [];
  }
}

export async function setScheduledReminders(items: ScheduledReminder[]): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    [SCHEDULED_REMINDERS_KEY, JSON.stringify(items)]
  );
}
/** Alerts only wait for the next time, so a handful is plenty. */
const ALERT_QUEUE_KEPT = 20;

/** Spending alerts waiting for the next notification time (see planNotifications). */
export async function getAlertQueue(): Promise<QueuedAlert[]> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', [
    ALERT_QUEUE_KEY,
  ]);
  try {
    const parsed: unknown = row ? JSON.parse(row.value) : [];
    return Array.isArray(parsed)
      ? parsed.filter(
          (a): a is QueuedAlert => !!a && typeof a.id === 'string' && typeof a.queuedAt === 'string'
        )
      : [];
  } catch {
    return [];
  }
}

async function writeAlertQueue(alerts: QueuedAlert[]): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    [ALERT_QUEUE_KEY, JSON.stringify(alerts.slice(-ALERT_QUEUE_KEPT))]
  );
}

export async function setAlertQueue(alerts: QueuedAlert[], original?: QueuedAlert[]): Promise<void> {
  await withSettingsLock(async () => {
    if (!original) return writeAlertQueue(alerts);
    // A rebuild resolves a snapshot while other writers can queue alerts. Replace only unchanged entries.
    const before = new Map(original.map((a) => [a.id, JSON.stringify(a)]));
    const resolved = new Map(alerts.map((a) => [a.id, a]));
    const next = (await getAlertQueue()).flatMap((a) => {
      if (!before.has(a.id) || before.get(a.id) !== JSON.stringify(a)) return [a];
      const updated = resolved.get(a.id);
      return updated ? [updated] : [];
    });
    await writeAlertQueue(next);
  });
}

/** Adds alerts to the queue; one already queued under the same id is replaced, not doubled. */
export async function addQueuedAlerts(alerts: QueuedAlert[]): Promise<void> {
  if (alerts.length === 0) return;
  const ids = new Set(alerts.map((a) => a.id));
  await withSettingsLock(async () => {
    await writeAlertQueue([...(await getAlertQueue()).filter((a) => !ids.has(a.id)), ...alerts]);
  });
}
