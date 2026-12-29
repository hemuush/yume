import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import {
  getAlertQueue,
  getAppLockEnabled,
  getNotificationPermissionAsked,
  getNotificationPrefs,
  getScheduledReminders,
  setAlertQueue,
  setNotificationPermissionAsked,
  setScheduledReminders,
} from '@/db/settings';
import {
  hasLoggedOn,
  listCardBillsDue,
  listEntriesToRecord,
  listLoansDue,
  listReminderAttention,
} from '@/db/notificationData';
import { resolveQueuedSpendAlerts } from '@/db/queuedSpendAlerts';
import { theme } from '@/constants/theme';
import { toLocalIsoDate } from './date';
import { recordRebuild } from './rebuildState';
import { errorMessage } from './errorMessage';
import {
  NOTIFICATION_ROUTES,
  NotificationRoute,
  planNotifications,
  type AttentionItem,
} from './notificationPlan';
import { logCopy } from './notificationCopy';

export { NOTIFICATION_ROUTES };
export type { NotificationRoute };

/** Kept as 'default' so a phone that already has the channel keeps its sound/importance settings. */
const NOTIFICATION_CHANNEL_ID = 'default';

/** The reminder plan owns this prefix. The amount-free delivery test is independent of rebuilds. */
const ID_PREFIX = 'yume-';
const DELIVERY_TEST_DELAY_SECONDS = 60;

// Foreground behavior — without this, a notification fired while the app is
// open never shows anything at all on some platforms.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function ensureAndroidChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    await Notifications.setNotificationChannelAsync(NOTIFICATION_CHANNEL_ID, {
      name: 'Yume reminders',
      importance: Notifications.AndroidImportance.DEFAULT,
      lightColor: theme.colors.primary,
      // Only hides them on phones set to hide private notifications; with app lock on the text itself leaves them out.
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
    });
  } catch (err) {
    const msg = errorMessage(err ?? '');
    if (msg.includes('NullPointerException') || msg.includes('ExpoNotificationChannelManager')) {
      return;
    }
    throw err;
  }
}

let permissionRequest: Promise<boolean> | null = null;

/** Startup and Settings share one native permission prompt. Failed native calls can be retried. */
export function requestNotificationPermission(): Promise<boolean> {
  permissionRequest ??= (async () => {
    // Android 13's permission prompt needs a channel to exist first.
    await ensureAndroidChannel();
    const existing = await Notifications.getPermissionsAsync();
    if (existing.granted) return true;
    if (existing.canAskAgain === false) return false;
    const result = await Notifications.requestPermissionsAsync();
    if (Platform.OS === 'android') {
      try {
        await setNotificationPermissionAsked();
      } catch (e) {
        console.warn('Remembering notification permission request failed:', e);
      }
    }
    return result.granted;
  })().finally(() => {
    permissionRequest = null;
  });
  return permissionRequest;
}

/**
 * Asks for notification permission once, on its own, when reminders are on but the phone has never been asked.
 * Android 13 and later grant nothing until an app asks, and the morning reminder is on from the start, so
 * without this a new install schedules reminders the phone silently drops until the person finds Settings.
 * Asks at most once per phone (the system only shows the prompt twice anyway); later, Notifications settings
 * explains how to turn it on. Returns whether permission is now granted.
 */
export async function askNotificationPermissionOnce(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain || (await getNotificationPermissionAsked())) return false;
  const prefs = await getNotificationPrefs();
  if (!prefs.morningEnabled && !prefs.eveningEnabled) return false;
  const granted = await requestNotificationPermission();
  if (granted) await rebuildNotifications();
  return granted;
}

export interface NotificationDeliveryStatus {
  morningCount?: number;
  eveningCount?: number;
  permitted: boolean;
  channelBlocked: boolean;
  scheduledCount: number;
}

/** App permission and the reminder channel are independent Android settings. */
export async function getNotificationDeliveryStatus(): Promise<NotificationDeliveryStatus> {
  const [permission, scheduled, channel] = await Promise.all([
    Notifications.getPermissionsAsync(),
    Notifications.getAllScheduledNotificationsAsync(),
    Platform.OS === 'android'
      ? Notifications.getNotificationChannelAsync(NOTIFICATION_CHANNEL_ID)
      : Promise.resolve(null),
  ]);
  return {
    permitted: !!permission?.granted,
    channelBlocked: channel?.importance === Notifications.AndroidImportance.NONE,
    morningCount: (scheduled ?? []).filter((n) => /^yume-\d{4}-\d{2}-\d{2}-morning$/.test(n.identifier))
      .length,
    eveningCount: (scheduled ?? []).filter((n) => /^yume-\d{4}-\d{2}-\d{2}-evening$/.test(n.identifier))
      .length,
    scheduledCount: (scheduled ?? []).filter((n) =>
      /^yume-\d{4}-\d{2}-\d{2}-(morning|evening)$/.test(n.identifier)
    ).length,
  };
}

/** Test either channel presentation now or the same dated alarm used by reminders. */
export async function sendTestNotification(mode: 'now' | 'scheduled' = 'now'): Promise<void> {
  if (!(await requestNotificationPermission()))
    throw new Error('Allow Yume notifications in phone settings first.');
  const channel =
    Platform.OS === 'android'
      ? await Notifications.getNotificationChannelAsync(NOTIFICATION_CHANNEL_ID)
      : null;
  if (channel?.importance === Notifications.AndroidImportance.NONE)
    throw new Error('Enable the Yume reminders category in phone notification settings.');
  await Notifications.scheduleNotificationAsync({
    identifier: mode === 'scheduled' ? 'delivery-test-yume' : 'yume-delivery-test',
    content: {
      title: 'Yume notification test',
      body:
        mode === 'scheduled'
          ? 'This checks scheduled reminder delivery.'
          : 'Reminders use this notification category.',
      sound: 'default',
      data: { url: '/add-transaction' },
    },
    trigger:
      mode === 'scheduled'
        ? {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: new Date(Date.now() + DELIVERY_TEST_DELAY_SECONDS * 1000),
            channelId: NOTIFICATION_CHANNEL_ID,
          }
        : { channelId: NOTIFICATION_CHANNEL_ID },
  });
}

/**
 * One-time cleanup: identifiers were `flynse-*` before the Yume rename; any still scheduled under that prefix
 * would linger forever (rebuilds only cancel `yume-*` ids). Best-effort, run once on startup.
 */
export async function cancelLegacyScheduledNotifications(): Promise<void> {
  // The background task behind the old notification buttons is gone; drop its registration too.
  await Notifications.unregisterTaskAsync('yume-notification-actions').catch(() => {});
  try {
    const all = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(
      all
        .filter((n) => typeof n.identifier === 'string' && n.identifier.startsWith('flynse-'))
        .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier).catch(() => {}))
    );
  } catch {
    // best effort — an OS that clears these on reinstall makes it moot anyway
  }
}

/** Where a tap leads: a screen on the fixed list, or one loan's payment. */
type NotificationTarget = NotificationRoute | `/loans?pay=${string}`;

/** The screen a tapped notification asks for, or null if it carries none this app knows. */
export function notificationRoute(
  response: Notifications.NotificationResponse | null
): NotificationTarget | null {
  const data = response?.notification.request.content.data;
  const url = data?.url;
  if (typeof url !== 'string' || !(NOTIFICATION_ROUTES as readonly string[]).includes(url)) return null;
  // An EMI reminder about one loan opens its payment, like its row in Notifications. The Loans page says so if it's gone.
  if (url === '/loans' && typeof data?.loanId === 'string' && data.loanId)
    return `/loans?pay=${encodeURIComponent(data.loanId)}`;
  return url as NotificationRoute;
}

let rebuildChain: Promise<unknown> = Promise.resolve();
/** The rebuild queued behind the running one, until it starts: later callers share it rather than queue their own. */
let waiting: Promise<boolean> | null = null;

/**
 * Works out everything to notify about (planNotifications) from settings and data, then replaces whatever is
 * scheduled. Safe to re-call; serialized; never throws; false when enabled reminders cannot be scheduled. A rebuild
 * reads everything when it starts, so calls made before it starts share it: a burst of saves runs one, not one each.
 */
export function rebuildNotifications(): Promise<boolean> {
  if (waiting) return waiting;
  const start = () => {
    waiting = null;
    return doRebuild();
  };
  const run = rebuildChain.then(start, start).then((ok) => {
    lastRebuildFailed = !ok;
    recordRebuild(ok);
    return ok;
  });
  waiting = run;
  rebuildChain = run;
  return run;
}

/** Whether the latest rebuild, from any caller (the one at app start included), could not schedule what is enabled. */
let lastRebuildFailed = false;
export const rebuildFailed = () => lastRebuildFailed;

/** The reminders this run of the app set with the phone today. A force-stopped app loses its alarms, and this with them. */
let armed: { day: string; ids: Set<string> } = { day: '', ids: new Set() };

/** Whether the phone already holds exactly this reminder. */
function isPending(
  pending: Notifications.NotificationRequest | undefined,
  n: ReturnType<typeof planNotifications>['notifications'][number]
): boolean {
  const trigger = pending?.trigger;
  return (
    !!pending &&
    !!trigger &&
    'value' in trigger &&
    trigger.value === n.at.getTime() &&
    'channelId' in trigger &&
    trigger.channelId === NOTIFICATION_CHANNEL_ID &&
    pending.content.title === n.title &&
    pending.content.body === n.body &&
    pending.content.data?.url === n.route &&
    (pending.content.data?.loanId ?? null) === (n.payLoanId ?? null)
  );
}

async function doRebuild(): Promise<boolean> {
  let scheduled: Notifications.NotificationRequest[] = [];
  const acceptedIds = new Set<string>();
  const pendingIds = new Set<string>();
  const cancel = async (ids: string[]): Promise<boolean> => {
    const results = await Promise.allSettled(
      ids.map(async (id) => {
        await Notifications.cancelScheduledNotificationAsync(id);
      })
    );
    results.forEach((result, i) => {
      if (result.status === 'rejected')
        console.error(`Cancelling notification ${ids[i]} failed:`, result.reason);
    });
    return results.every((result) => result.status === 'fulfilled');
  };
  try {
    scheduled = (await Notifications.getAllScheduledNotificationsAsync()) ?? [];
    scheduled.forEach((request) => pendingIds.add(request.identifier));
    const logDate = toLocalIsoDate(new Date());
    const [prefs, loans, queuedAlerts, initiallyLogged, previousReminders, locked] = await Promise.all([
      getNotificationPrefs(),
      listLoansDue(),
      getAlertQueue(),
      hasLoggedOn(logDate),
      getScheduledReminders(),
      // Unreadable counts as on: better a vague reminder than a balance on the lock screen.
      getAppLockEnabled().catch(() => true),
    ]);
    const alerts = await resolveQueuedSpendAlerts(queuedAlerts);
    let attentionFailed = false;
    // Each is read on its own, so one that fails leaves the others' reminders in place.
    const orNone = (read: Promise<AttentionItem[]>): Promise<AttentionItem[]> =>
      read.catch((err) => {
        attentionFailed = true;
        console.error('Reading planned reminders failed:', err);
        return [];
      });
    const attention: AttentionItem[] = [];
    if (prefs.morningEnabled || prefs.eveningEnabled) {
      const today = toLocalIsoDate(new Date());
      attention.push(
        ...(await orNone(listReminderAttention(today, !!prefs.recurringAlerts, !!prefs.refundAlerts)))
      );
      if (prefs.billAlerts)
        attention.push(
          ...(await orNone(listCardBillsDue(today))),
          ...(await orNone(listEntriesToRecord(today)))
        );
    }
    const now = new Date();
    const loggedToday =
      toLocalIsoDate(now) === logDate ? initiallyLogged : await hasLoggedOn(toLocalIsoDate(now));
    const { notifications, waitingAlerts } = planNotifications({
      prefs,
      loans,
      alerts,
      attention,
      loggedToday,
      now,
      previouslyScheduled: previousReminders,
      pendingNotificationIds: [...pendingIds],
      hideDetails: locked,
    });

    let permitted = true;
    if (notifications.length > 0) {
      const permission = await Notifications.getPermissionsAsync();
      permitted = !!permission?.granted;
      if (permitted) await ensureAndroidChannel();
      if (permitted && Platform.OS === 'android') {
        try {
          const channel = await Notifications.getNotificationChannelAsync(NOTIFICATION_CHANNEL_ID);
          if (channel) {
            permitted = channel.importance !== Notifications.AndroidImportance.NONE;
          }
        } catch {
          // Expo Go or unsupported Android environments: safely continue without throwing.
        }
      }
    }
    let allScheduled = permitted && !attentionFailed;
    const acceptedTimes = new Set<number>();
    if (permitted && Platform.OS === 'android' && prefs.eveningEnabled && !loggedToday) {
      const eveningAt = new Date(now);
      eveningAt.setHours(prefs.eveningHour, prefs.eveningMinute, 0, 0);
      if (eveningAt <= now) {
        const id = `yume-${toLocalIsoDate(now)}-evening`;
        const pending = scheduled.find((request) => request.identifier === id);
        const trigger = pending?.trigger;
        const { title, body } = logCopy(now.getDay());
        // Expo returns Android date triggers with a numeric value. Keep only the plain logging alert:
        // merged payloads can contain topic details whose eligibility has changed since scheduling.
        if (
          pending &&
          trigger &&
          'type' in trigger &&
          trigger.type === Notifications.SchedulableTriggerInputTypes.DATE &&
          'value' in trigger &&
          trigger.value === eveningAt.getTime() &&
          trigger.channelId === NOTIFICATION_CHANNEL_ID &&
          pending.content.title === title &&
          pending.content.body === body &&
          pending.content.data?.url === '/add-transaction'
        ) {
          acceptedIds.add(id);
        }
      }
    }
    const nextReminders = previousReminders.filter(
      (item) => new Date(item.at).getTime() <= now.getTime() && !pendingIds.has(item.notificationId ?? '')
    );
    // Setting an alarm is a round trip to the system each, and a save changes few of them: one this run of the app set
    // today, still there word for word, is left as it is. The first rebuild of a run or a day sets them all again.
    const day = toLocalIsoDate(now);
    if (armed.day !== day) armed = { day, ids: new Set() };
    const pendingById = new Map(scheduled.map((request) => [request.identifier, request]));
    for (const n of permitted ? notifications : []) {
      try {
        // Bridge/database work can straddle a slot. Never submit an already-passed date.
        if (n.at.getTime() <= Date.now()) {
          allScheduled = false;
          continue;
        }
        if (!armed.ids.has(n.id) || !isPending(pendingById.get(n.id), n)) {
          armed.ids.delete(n.id);
          await Notifications.scheduleNotificationAsync({
            identifier: n.id,
            content: {
              title: n.title,
              body: n.body,
              sound: 'default',
              data: { url: n.route, ...(n.payLoanId && { loanId: n.payLoanId }) },
            },
            trigger: {
              type: Notifications.SchedulableTriggerInputTypes.DATE,
              date: n.at,
              channelId: NOTIFICATION_CHANNEL_ID,
            },
          });
          armed.ids.add(n.id);
        }
        acceptedIds.add(n.id);
        acceptedTimes.add(n.at.getTime());
        nextReminders.push(
          ...n.reminderKeys.map((key) => ({ key, at: n.at.toISOString(), notificationId: n.id }))
        );
      } catch (err) {
        allScheduled = false;
        console.error(`Scheduling notification ${n.id} failed:`, err);
      }
    }
    // A failed replacement must not preserve stale names/amounts under the same ID. This also
    // clears old payloads while permission/the channel is off, before the phone can enable them again.
    const allCancelled = await cancel(
      scheduled
        .filter(
          (n) =>
            typeof n.identifier === 'string' &&
            n.identifier.startsWith(ID_PREFIX) &&
            !acceptedIds.has(n.identifier)
        )
        .map((n) => n.identifier)
    );
    const reconciledAlerts = waitingAlerts.map((alert) => {
      if (alert.scheduledFor && !acceptedTimes.has(new Date(alert.scheduledFor).getTime())) {
        const pending = { ...alert };
        delete pending.scheduledFor;
        delete pending.scheduledNotificationId;
        return pending;
      }
      return alert;
    });
    // Record acceptance per slot, including partial success; failed slots remain retryable.
    if (JSON.stringify(reconciledAlerts) !== JSON.stringify(queuedAlerts))
      await setAlertQueue(reconciledAlerts, queuedAlerts);
    await setScheduledReminders(nextReminders);
    return allScheduled && allCancelled;
  } catch (err) {
    console.error('rebuildNotifications failed:', err);
    // Unknown current content must not leave an obsolete financial payload armed after a failed read.
    await cancel([
      ...new Set([
        ...scheduled.filter((n) => n.identifier?.startsWith(ID_PREFIX)).map((n) => n.identifier),
        ...acceptedIds,
      ]),
    ]);
    try {
      const queue = await getAlertQueue();
      const pending = queue.map((alert) => {
        if (
          !alert.scheduledFor ||
          (new Date(alert.scheduledFor).getTime() <= Date.now() &&
            !pendingIds.has(alert.scheduledNotificationId ?? '') &&
            !acceptedIds.has(alert.scheduledNotificationId ?? ''))
        )
          return alert;
        const copy = { ...alert };
        delete copy.scheduledFor;
        delete copy.scheduledNotificationId;
        return copy;
      });
      if (JSON.stringify(queue) !== JSON.stringify(pending)) await setAlertQueue(pending, queue);
      await setScheduledReminders(
        (await getScheduledReminders()).filter(
          (item) =>
            new Date(item.at).getTime() <= Date.now() &&
            !pendingIds.has(item.notificationId ?? '') &&
            !acceptedIds.has(item.notificationId ?? '')
        )
      );
    } catch (cleanupError) {
      console.warn('Clearing notification acceptance after failure failed:', cleanupError);
    }
    return false;
  }
}

/**
 * Calls `onRoute` whenever the user taps a Yume notification, including the tap that cold-started the app.
 * That launch response is cleared once read (else re-delivered every launch). Returns the unsubscribe function.
 */
export function subscribeToNotificationTaps(onRoute: (route: NotificationTarget) => void): () => void {
  let active = true;
  const take = (response: Notifications.NotificationResponse | null) => {
    if (!response) return;
    try {
      Notifications.clearLastNotificationResponse();
    } catch {
      // best effort — worst case the same screen opens again on the next launch
    }
    const route = notificationRoute(response);
    if (route && active) onRoute(route);
  };
  try {
    take(Notifications.getLastNotificationResponse());
  } catch {
    // no launch response to read — the live listener below still works
  }
  const sub = Notifications.addNotificationResponseReceivedListener(take);
  return () => {
    active = false;
    sub.remove();
  };
}
