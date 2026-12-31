import {
  billCopy,
  cardBillCopy,
  emiCopy,
  emiOverdueCopy,
  emiTomorrowCopy,
  keepGoingCopy,
  logCopy,
  recordCopy,
  refundCopy,
  transferCopy,
} from './notificationCopy';
import { formatMoney } from './money';
import { dayMonth } from './dateLabels';
import { clampSlotMinutes, TimeSlotKind } from './notificationTimes';
import { toLocalIsoDate, addDaysToIsoDate, parseLocalIsoDate } from './date';
import {
  NOTIFICATION_ROUTES,
  type NotificationRoute,
  type QueuedAlert,
  type ResolvedAlert,
  type ScheduledReminder,
} from './queuedAlert';

export { NOTIFICATION_ROUTES };
export type { NotificationRoute, QueuedAlert };

/**
 * What Yume will notify about in the coming days, planned in one place so two never land together.
 * At most two times a day (notificationTimes.ts); items due together merge into one, most pressing first.
 */

/** How many days ahead the daily and Monday notifications are scheduled. */
export const PLAN_DAYS = 14;
/** How many days ahead dated payments (EMIs, scheduled bills and transfers) are scheduled, for someone away from the app. */
export const PAYMENT_PLAN_DAYS = 90;
/**
 * The most notifications set at once, the soonest kept. Android allows an app 500 alarms and each rebuild sets them all
 * again, so this stays well under it. The daily plan alone takes at most 29, so the cap only ever drops far-off ones.
 */
export const MAX_PLANNED = 80;
/** An unpaid EMI is reminded of once a day for this many days after its due day, then left to the app. */
const OVERDUE_EMI_DAYS = 7;
/** A "Confirm first" entry is reminded of on its due day and this many days after, until it is recorded or skipped. */
const RECORD_DAYS = 3;
/** A card bill is reminded of this many days before it is due, on the day, and on these days after while it is unpaid. */
const CARD_DAYS_BEFORE = 3;
const CARD_LATE_DAYS = [1, 3, 7];
/** Past the daily plan, one reminder this many days after a due date stands in for the daily ones. */
const FAR_LATE_DAY = 3;
/** Past the daily plan, the least days between two due-day reminders of one "Confirm first" entry. */
const FAR_REPEAT_DAYS = 7;
/** A spending alert nobody could be notified about (both times off) is dropped after this long. */
const ALERT_MAX_AGE_DAYS = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

/** An unpaid installment of a borrowed loan; a loan with several missed or coming up has one each. */
export interface PlanLoan {
  id: string;
  counterparty: string;
  /** YYYY-MM-DD */
  dueDate: string;
  emiMinor: number;
}

export interface PlanPrefs {
  recurringAlerts?: boolean;
  refundAlerts?: boolean;
  morningEnabled: boolean;
  morningHour: number;
  morningMinute: number;
  eveningEnabled: boolean;
  eveningHour: number;
  eveningMinute: number;
  overspendAlerts: boolean;
  billAlerts: boolean;
}

/** Something dated to be reminded of, besides EMIs. */
export interface AttentionItem {
  /**
   * 'record' is a "Confirm first" entry waiting to be recorded, one item for each of its runs. 'card' is a credit card
   * bill, without an amount while its statement is still to come.
   */
  kind: 'bill' | 'refund' | 'wish' | 'record' | 'card';
  id: string;
  label: string;
  date: string;
  /** The bill's amount or the refund expected, in minor units; left out when unknown. */
  amountMinor?: number;
  currency?: string;
  /** A bill that is a transfer between accounts, such as a SIP. */
  transfer?: boolean;
  /** A 'record' entry that brings money in, such as pay. */
  income?: boolean;
  /** A 'card' bill not to be called late: its minimum was paid, or it was due before the card was added. */
  neverLate?: boolean;
}

interface PlannedNotification {
  /** Always starts with `yume-`, which is how a rebuild finds what to cancel. */
  id: string;
  at: Date;
  title: string;
  body: string;
  route: NotificationRoute;
  /** The one loan its EMIs are for, so a tap opens that payment; missing when there are several. */
  payLoanId?: string;
  reminderKeys: string[];
}

interface Entry {
  title: string;
  body: string;
  extra: string;
  route: NotificationRoute;
  /** The loans an EMI reminder is about. */
  loanIds?: string[];
  reminderKeys?: string[];
  /** Says nothing about money or people, so it reads the same with app lock on. */
  discreet?: boolean;
  /** What its title says with app lock on, when the route's own line doesn't fit. */
  lockedTitle?: string;
  /** Only a heads-up for tomorrow: what is due today or late goes before it. */
  ahead?: boolean;
}

/** What a notification says instead with app lock on: it can be read on the lock screen. */
const LOCKED_TITLES: Partial<Record<NotificationRoute, string>> = {
  '/loans': 'A loan payment needs a look',
  '/recurring': 'A bill goes out tomorrow',
  '/(tabs)/plan': 'A refund needs a look',
};

function withoutDetails(entry: Entry): Entry {
  if (entry.discreet) return entry;
  const title = entry.lockedTitle ?? LOCKED_TITLES[entry.route] ?? 'A spending alert';
  return { ...entry, title, body: 'Open Yume to see the details.', extra: title };
}

interface Slot {
  kind: TimeSlotKind;
  minutes: number;
}

function enabledSlots(prefs: PlanPrefs): Slot[] {
  const slots: Slot[] = [];
  if (prefs.morningEnabled) {
    slots.push({
      kind: 'morning',
      minutes: clampSlotMinutes('morning', prefs.morningHour * 60 + prefs.morningMinute),
    });
  }
  if (prefs.eveningEnabled) {
    slots.push({
      kind: 'evening',
      minutes: clampSlotMinutes('evening', prefs.eveningHour * 60 + prefs.eveningMinute),
    });
  }
  return slots;
}

function startOfDay(date: Date, plusDays = 0): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + plusDays);
}

function slotTime(day: Date, slot: Slot): Date {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, slot.minutes);
}

function slotId(day: Date, slot: Slot): string {
  return `yume-${toLocalIsoDate(day)}-${slot.kind}`;
}

/** The days between two dates, counted on the calendar. */
function daysBetween(from: Date, to: Date): number {
  return Math.round((startOfDay(to).getTime() - startOfDay(from).getTime()) / DAY_MS);
}

export function planNotifications(input: {
  attention?: AttentionItem[];
  prefs: PlanPrefs;
  loans: PlanLoan[];
  alerts: ResolvedAlert[];
  loggedToday: boolean;
  now: Date;
  previouslyScheduled?: ScheduledReminder[];
  pendingNotificationIds?: string[];
  /** App lock is on: leave amounts and names out. */
  hideDetails?: boolean;
}): { notifications: PlannedNotification[]; waitingAlerts: QueuedAlert[] } {
  const { prefs, loans, alerts, loggedToday, now } = input;
  const slots = enabledSlots(prefs);
  const today = startOfDay(now);
  const pendingIds = new Set(input.pendingNotificationIds ?? []);
  const elapsedTopics = new Set(
    (input.previouslyScheduled ?? [])
      .filter(
        (item) => new Date(item.at).getTime() <= now.getTime() && !pendingIds.has(item.notificationId ?? '')
      )
      .map((item) => item.key)
  );
  const topicKey = (day: Date, kind: string, id = '') => `${toLocalIsoDate(day)}:${kind}:${id}`;

  // What is due at each time, keyed by the time's own id.
  const due = new Map<string, { day: Date; slot: Slot; entries: Entry[] }>();
  const add = (day: Date, slot: Slot, entry: Entry) => {
    const id = slotId(day, slot);
    const bucket = due.get(id) ?? { day, slot, entries: [] };
    bucket.entries.push(entry);
    due.set(id, bucket);
  };
  /** The first time on `day` that is still ahead of us. */
  const firstSlotOn = (day: Date): Slot | undefined => slots.find((s) => slotTime(day, s) > now);

  for (const item of input.attention ?? []) {
    if ((item.kind === 'bill' && !prefs.recurringAlerts) || (item.kind === 'refund' && !prefs.refundAlerts))
      continue;
    // Planned on their own below.
    if (item.kind === 'record' || item.kind === 'card') continue;
    if (item.kind === 'wish') {
      const day = parseLocalIsoDate(item.date);
      const key = topicKey(day, 'wish', item.id);
      const slot = firstSlotOn(day);
      if (slot && !elapsedTopics.has(key))
        add(day, slot, {
          title: 'Wishlist reminder',
          body: 'Take a moment to review your wishlist.',
          extra: 'Review your wishlist.',
          route: '/savings-goals?view=wishlist',
          reminderKeys: [key],
          discreet: true,
        });
      continue;
    }
    const dates =
      item.kind === 'bill' ? [addDaysToIsoDate(item.date, -1)] : [item.date, addDaysToIsoDate(item.date, 3)];
    for (const iso of dates) {
      const day = parseLocalIsoDate(iso);
      const horizon = item.kind === 'bill' ? PAYMENT_PLAN_DAYS : PLAN_DAYS;
      if (daysBetween(today, day) < 0 || daysBetween(today, day) >= horizon) continue;
      const key = topicKey(day, item.kind, item.id);
      if (elapsedTopics.has(key)) continue;
      const slot = firstSlotOn(day);
      if (!slot) continue;
      const late = item.kind === 'refund' && iso !== item.date;
      const amount = item.amountMinor != null ? formatMoney(item.amountMinor, item.currency) : null;
      add(day, slot, {
        ...(item.kind === 'refund'
          ? refundCopy(item.label, amount, late)
          : item.transfer
            ? { ...transferCopy(item.label, amount), lockedTitle: 'A transfer is set for tomorrow' }
            : billCopy(item.label, amount)),
        route: item.kind === 'bill' ? '/recurring' : '/(tabs)/plan',
        reminderKeys: [key],
        ...(item.kind === 'bill' && { ahead: true }),
      });
    }
  }

  if (prefs.billAlerts) {
    for (const bill of input.attention ?? []) {
      if (bill.kind !== 'card') continue;
      const due = parseLocalIsoDate(bill.date);
      for (const daysLeft of [CARD_DAYS_BEFORE, 0, ...CARD_LATE_DAYS.map((d) => -d)]) {
        const day = startOfDay(due, -daysLeft);
        const ahead = daysBetween(today, day);
        if (ahead < 0 || ahead >= PAYMENT_PLAN_DAYS) continue;
        // Nothing is known to be unpaid on a bill that hasn't come, and far ahead one late reminder is enough.
        if (
          daysLeft < 0 &&
          (bill.neverLate || bill.amountMinor == null || (ahead >= PLAN_DAYS && -daysLeft !== FAR_LATE_DAY))
        )
          continue;
        const key = topicKey(day, 'card', `${bill.id}:${bill.date}`);
        const slot = firstSlotOn(day);
        if (!slot || elapsedTopics.has(key)) continue;
        const amount = bill.amountMinor != null ? formatMoney(bill.amountMinor, bill.currency) : null;
        add(day, slot, {
          ...cardBillCopy(bill.label, amount, daysLeft, dayMonth(bill.date)),
          route: '/recurring',
          reminderKeys: [key],
          lockedTitle: 'A card bill needs a look',
        });
      }
    }
  }

  // Each run of a "Confirm first" entry starts its own reminders, so one never answered doesn't silence the next.
  if (prefs.billAlerts) {
    const byRule = new Map<string, AttentionItem[]>();
    for (const item of input.attention ?? [])
      if (item.kind === 'record') byRule.set(item.id, [...(byRule.get(item.id) ?? []), item]);
    for (const [id, items] of byRule) {
      const runs = [...items].sort((a, b) => (a.date < b.date ? -1 : 1));
      // One that runs every few days is said once a week past the daily plan, or it would use up MAX_PLANNED by itself.
      let lastFar = -FAR_REPEAT_DAYS;
      for (let i = 0; i < PAYMENT_PLAN_DAYS; i++) {
        const day = startOfDay(today, i);
        const iso = toLocalIsoDate(day);
        const waiting = runs.filter((run) => run.date <= iso);
        const latest = waiting.at(-1);
        if (!latest) continue;
        const late = daysBetween(parseLocalIsoDate(latest.date), day);
        if (late !== 0 && (i < PLAN_DAYS ? late > RECORD_DAYS : late !== FAR_LATE_DAY)) continue;
        const key = topicKey(day, 'record', id);
        const slot = firstSlotOn(day);
        if (!slot || elapsedTopics.has(key)) continue;
        if (i >= PLAN_DAYS && late === 0) {
          if (i - lastFar < FAR_REPEAT_DAYS) continue;
          lastFar = i;
        }
        add(day, slot, {
          ...recordCopy({
            label: latest.label,
            amount: latest.amountMinor != null ? formatMoney(latest.amountMinor, latest.currency) : null,
            income: !!latest.income,
            late,
            waiting: waiting.length,
            since: dayMonth(waiting[0].date),
          }),
          route: '/recurring',
          reminderKeys: [key],
          lockedTitle: 'A scheduled entry needs a look',
        });
      }
    }
  }

  // EMIs go out the day before and on the day they are due, at the first time that is still ahead.
  // However far off the next one is: a late due date should still be reminded of.
  if (prefs.billAlerts) {
    const addDated = (daysBefore: 0 | 1, kind: string, copy: typeof emiCopy) => {
      const byDate = new Map<string, PlanLoan[]>();
      for (const loan of loans) {
        const iso = addDaysToIsoDate(loan.dueDate, -daysBefore);
        const day = parseLocalIsoDate(iso);
        if (daysBetween(today, day) < 0 || elapsedTopics.has(topicKey(day, kind, loan.id))) continue;
        byDate.set(iso, [...(byDate.get(iso) ?? []), loan]);
      }
      for (const [iso, group] of byDate) {
        const day = parseLocalIsoDate(iso);
        const slot = firstSlotOn(day);
        if (slot)
          add(day, slot, {
            ...copy(group),
            route: '/loans',
            loanIds: group.map((loan) => loan.id),
            reminderKeys: group.map((loan) => topicKey(day, kind, loan.id)),
          });
      }
    };
    addDated(0, 'emi', emiCopy);
    addDated(1, 'emi-tomorrow', emiTomorrowCopy);
    // Missed the day: once a day until it's paid, for up to OVERDUE_EMI_DAYS after it was due. (Paying it
    // rebuilds the plan, which drops these.) A day that chases one names every EMI missed by then, older ones too.
    for (let i = 0; i < PAYMENT_PLAN_DAYS; i++) {
      const day = startOfDay(today, i);
      const overdue = loans
        .map((l) => ({ ...l, daysLate: daysBetween(parseLocalIsoDate(l.dueDate), day) }))
        .filter((l) => l.daysLate > 0 && !elapsedTopics.has(topicKey(day, 'emi', l.id)))
        .sort((a, b) => b.daysLate - a.daysLate);
      const chased = overdue.some((l) =>
        i < PLAN_DAYS ? l.daysLate <= OVERDUE_EMI_DAYS : l.daysLate === FAR_LATE_DAY
      );
      if (!chased) continue;
      const slot = firstSlotOn(day);
      const loanIds = [...new Set(overdue.map((loan) => loan.id))];
      if (slot)
        add(day, slot, {
          ...emiOverdueCopy(overdue, dayMonth),
          route: '/loans',
          loanIds,
          reminderKeys: loanIds.map((id) => topicKey(day, 'emi', id)),
        });
    }
  }

  for (let i = 0; i < PLAN_DAYS; i++) {
    const day = startOfDay(today, i);
    // The nudge to log goes at the Evening time only, and not on a day something is already logged.
    const evening = slots.find((s) => s.kind === 'evening');
    if (evening && slotTime(day, evening) > now && !(i === 0 && loggedToday)) {
      add(day, evening, { ...logCopy(day.getDay()), route: '/add-transaction', discreet: true });
    }
  }

  // The day after the plan ends: a reminder to open the app. Any open rebuilds the plan and replaces it, so it only
  // ever shows when Yume was not opened for the whole plan, which is when the reminders would otherwise stop silently.
  const first = slots[0];
  if (first)
    add(startOfDay(today, PLAN_DAYS), first, { ...keepGoingCopy(), route: '/(tabs)/plan', discreet: true });

  // A passed slot consumes an alert only after the OS accepted it. Permission/scheduler failures
  // leave it waiting for the next enabled time, within its original three-day lifetime.
  const waitingAlerts: QueuedAlert[] = [];
  if (prefs.overspendAlerts) {
    for (const alert of alerts) {
      const queuedAt = new Date(alert.queuedAt);
      if (Number.isNaN(queuedAt.getTime())) continue;
      if (now.getTime() - queuedAt.getTime() > ALERT_MAX_AGE_DAYS * DAY_MS) continue;
      if (
        alert.scheduledFor &&
        new Date(alert.scheduledFor).getTime() <= now.getTime() &&
        !pendingIds.has(alert.scheduledNotificationId ?? '')
      )
        continue;
      let found: { day: Date; slot: Slot } | undefined;
      for (let i = 0; i <= ALERT_MAX_AGE_DAYS + 1 && !found; i++) {
        const day = startOfDay(queuedAt > now ? queuedAt : now, i);
        const slot = slots.find((s) => slotTime(day, s) >= queuedAt && slotTime(day, s) > now);
        if (slot) found = { day, slot };
      }
      const { wordsOn, ...pending } = alert;
      delete pending.scheduledFor;
      delete pending.scheduledNotificationId;
      if (!found) {
        waitingAlerts.push(pending);
        continue;
      }
      if (slotTime(found.day, found.slot).getTime() - queuedAt.getTime() > ALERT_MAX_AGE_DAYS * DAY_MS)
        continue;
      // The scheduler persists this marker only for requests it successfully submits.
      waitingAlerts.push({
        ...pending,
        scheduledFor: slotTime(found.day, found.slot).toISOString(),
        scheduledNotificationId: slotId(found.day, found.slot),
      });
      add(found.day, found.slot, { ...pending, ...wordsOn?.(found.day) });
    }
  }

  // Morning has no message of its own: it carries what is due that day, and a day with nothing due gets no
  // notification at all (a daily "check your plans" is what gets every other notification ignored).

  const notifications = [...due.entries()]
    .map(([id, { day, slot, entries: found }]): PlannedNotification => {
      const entries = input.hideDetails ? found.map(withoutDetails) : found;
      // EMIs lead, then what is due or late today and spending alerts, tomorrow's bills, refunds and the logging nudge.
      const lead = [...entries].sort((a, b) => priority(a) - priority(b))[0];
      const rest = entries.filter((e) => e !== lead).sort((a, b) => priority(a) - priority(b));
      const loanIds = new Set(entries.flatMap((entry) => entry.loanIds ?? []));
      return {
        id,
        at: slotTime(day, slot),
        title: lead.title,
        body: [lead.body, ...new Set(rest.map((e) => e.extra).filter((line) => line !== lead.title))].join(
          '\n'
        ),
        route: lead.route,
        ...(loanIds.size === 1 && { payLoanId: [...loanIds][0] }),
        reminderKeys: entries.flatMap((entry) => entry.reminderKeys ?? []),
      };
    })
    .sort((a, b) => a.at.getTime() - b.at.getTime())
    .slice(0, MAX_PLANNED);

  return { notifications, waitingAlerts };
}

function priority(entry: Entry): number {
  switch (entry.route) {
    case '/loans':
      return 0;
    case '/recurring':
    case '/budgets':
    case '/reports':
      return entry.ahead ? 1.5 : 1;
    case '/(tabs)/plan':
      return 2;
    case '/savings-goals?view=wishlist':
      return 3;
    default:
      return 4;
  }
}
