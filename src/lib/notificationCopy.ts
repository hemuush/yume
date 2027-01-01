import { emiName } from './emiName';
import { formatMoney } from './money';
import { plural } from './plural';

/**
 * Wording of every Yume notification. Each leads with the fact and its number (who, how much, how late) and says
 * what is at stake, with no instruction to "tap" or "review": a notification is only read if the line itself is
 * worth reading. When several things are due together the first leads and the others join as extra lines, using
 * `extra` (a one-line form of the same thing).
 */
interface NotificationText {
  title: string;
  body: string;
  extra: string;
}

/**
 * The evening nudge, one line per weekday so it is not the same words every night. Each says what logging buys,
 * and one gives permission to ignore it on a day nothing was spent.
 */
const LOG_LINES: { title: string; body: string }[] = [
  { title: 'Anything to log from today?', body: 'Add it while it’s fresh.' },
  { title: 'Log today before you forget', body: 'Cash and small spends are easy to miss.' },
  { title: 'Did you spend anything today?', body: 'Add it now, while you still remember the amount.' },
  { title: 'Is today’s spending in?', body: 'Add what’s missing before tomorrow.' },
  { title: 'Close out today', body: 'Add what you spent. If it was a no-spend day, ignore this.' },
  { title: 'Today’s spends, while they’re fresh', body: 'Your budgets count what you’ve logged.' },
  { title: 'Anything from today missing?', body: 'Add it now, not from memory at month end.' },
];

/** The evening nudge for a weekday (0 = Sunday). */
export function logCopy(weekday: number): NotificationText {
  const line = LOG_LINES[((weekday % 7) + 7) % 7];
  return { ...line, extra: line.title };
}

/** The last reminder of a plan: it only ever shows if Yume was not opened for the whole plan, which is when the reminders would stop. */
export function keepGoingCopy(): NotificationText {
  return {
    title: 'Open Yume to keep reminders going',
    body: 'Daily reminders are set two weeks at a time. Open the app once to set the next two weeks.',
    extra: 'Open Yume to keep reminders going',
  };
}

/** One or more EMIs due the same day, as one entry. */
export function emiCopy(loans: { counterparty: string; emiMinor: number }[]): NotificationText {
  const total = formatMoney(loans.reduce((sum, l) => sum + l.emiMinor, 0));
  if (loans.length === 1) {
    const [loan] = loans;
    const line = `${emiName(loan.counterparty)} ${formatMoney(loan.emiMinor)} is due today`;
    return { title: line, body: 'Paid on time, it stays off your late list.', extra: line };
  }
  const line = `${loans.length} EMIs due today: ${total}`;
  return {
    title: line,
    body: loans.map((l) => `${l.counterparty} · ${formatMoney(l.emiMinor)}`).join('\n'),
    extra: line,
  };
}

/** One or more EMIs due the next day, as one entry. */
export function emiTomorrowCopy(loans: { counterparty: string; emiMinor: number }[]): NotificationText {
  const one = loans.length === 1;
  const total = formatMoney(loans.reduce((sum, l) => sum + l.emiMinor, 0));
  const line = one
    ? `${emiName(loans[0].counterparty)} ${total} is due tomorrow`
    : `${loans.length} EMIs due tomorrow: ${total}`;
  return {
    title: line,
    body: one
      ? 'Make sure the account has enough for it.'
      : loans.map((l) => `${l.counterparty} · ${formatMoney(l.emiMinor)}`).join('\n'),
    extra: line,
  };
}

/** The most late EMIs named in one notification; the rest are counted. */
const LATE_EMI_LINES = 4;

/** EMIs still unpaid after their due day, as one entry. `dueLabel` words a due date ("3 Oct"). */
export function emiOverdueCopy(
  loans: { counterparty: string; emiMinor: number; dueDate: string; daysLate: number }[],
  dueLabel: (iso: string) => string
): NotificationText {
  const total = formatMoney(loans.reduce((sum, l) => sum + l.emiMinor, 0));
  if (loans.length === 1) {
    const [loan] = loans;
    const line = `${emiName(loan.counterparty)} is ${plural(loan.daysLate, 'day')} late`;
    return {
      title: line,
      body: `${formatMoney(loan.emiMinor)}, was due ${dueLabel(loan.dueDate)}. Marking it paid stops these reminders.`,
      extra: line,
    };
  }
  const line = `${loans.length} EMIs are late: ${total}`;
  const more = loans.length - LATE_EMI_LINES;
  return {
    title: line,
    body: [
      ...loans
        .slice(0, LATE_EMI_LINES)
        .map((l) => `${l.counterparty} · ${formatMoney(l.emiMinor)}, due ${dueLabel(l.dueDate)}`),
      ...(more > 0 ? [`and ${more} more`] : []),
    ].join('\n'),
    extra: line,
  };
}

/**
 * A credit card bill, `daysLeft` days before it is due (negative once late). `amount` is what is left to pay, or null for
 * a bill whose statement hasn't come yet.
 */
export function cardBillCopy(
  name: string,
  amount: string | null,
  daysLeft: number,
  dueLabel: string
): NotificationText {
  if (daysLeft < 0) {
    const line = `${name} bill is ${plural(-daysLeft, 'day')} late`;
    return {
      title: line,
      body: `${amount ? `${amount} left, was` : 'It was'} due ${dueLabel}. Recording the payment stops these reminders.`,
      extra: line,
    };
  }
  const when = daysLeft === 0 ? 'today' : daysLeft === 1 ? 'tomorrow' : `in ${daysLeft} days`;
  const line = `${name} bill${amount ? ` ${amount}` : ''} is due ${when}`;
  return {
    title: line,
    body: amount
      ? 'Record the payment here once you’ve made it.'
      : 'Check the amount on your statement, and record the payment here.',
    extra: line,
  };
}

/** A recurring bill that goes out tomorrow. `amount` is left out when it isn't known. */
export function billCopy(label: string, amount: string | null): NotificationText {
  const line = `${label}${amount ? ` ${amount}` : ''} goes out tomorrow`;
  return { title: line, body: 'Make sure the account has enough for it.', extra: line };
}

/** A SIP or another scheduled transfer that runs tomorrow. */
export function transferCopy(label: string, amount: string | null): NotificationText {
  const line = `${label}${amount ? ` ${amount}` : ''} is set for tomorrow`;
  return { title: line, body: 'Make sure the account has enough for it.', extra: line };
}

/**
 * A "Confirm first" entry from its due day until it is recorded or skipped. `waiting` counts every run of it still
 * unanswered, this one included; `late` is how many days ago the latest was due.
 */
export function recordCopy(entry: {
  label: string;
  amount: string | null;
  income: boolean;
  late: number;
  waiting: number;
  /** When the oldest unanswered run was due, in words. */
  since: string;
}): NotificationText {
  const { label, amount, income, late, waiting, since } = entry;
  const stop = 'Recording or skipping it stops these reminders.';
  if (late > 0 && waiting > 1) {
    const line = `${label}: ${waiting} are still to be recorded`;
    return { title: line, body: `The first was due ${since}. ${stop}`, extra: line };
  }
  if (late > 0) {
    const line = `${label} is still to be recorded`;
    return { title: line, body: `${amount ? `${amount}, was` : 'Was'} due ${since}. ${stop}`, extra: line };
  }
  const line = `${label}${amount ? ` ${amount}` : ''} ${income ? 'should arrive' : 'is due'} today`;
  const earlier = waiting > 1 ? ` ${plural(waiting - 1, 'earlier one')} still waiting.` : '';
  return {
    title: line,
    body: `Record it in Yume once it ${income ? 'lands' : 'goes out'}.${earlier}`,
    extra: line,
  };
}

/** A refund due today, or (`late`) still not in a few days after. */
export function refundCopy(label: string, amount: string | null, late: boolean): NotificationText {
  const title = late ? `${label} refund: still waiting?` : `${label} refund should arrive today`;
  const what = amount ? `${amount} expected. ` : '';
  return {
    title,
    body: late
      ? `${what}It was due a few days ago. Mark it received once it lands.`
      : `${what}Mark it received when it lands.`,
    extra: late ? `${label} refund is still pending` : `${label} refund is due today`,
  };
}

/**
 * A budget passing 80% of its limit ('near'), or going over it. `daysLeft` (days after today, as Home counts them) is only
 * said when it is this month's. `endedMonth` names the budget's month once that is over: a new one has begun since.
 */
export function budgetAlertCopy(
  level: 'near' | 'over',
  categoryName: string,
  spent: string,
  limit: string,
  left: string,
  over: string,
  daysLeft?: number,
  endedMonth?: string
): NotificationText {
  if (endedMonth) {
    const title =
      level === 'over'
        ? `${categoryName} went ${over} over its ${endedMonth} budget`
        : `${categoryName} ended ${endedMonth} with ${left} left in its budget`;
    return { title, body: `${spent} spent of ${limit}.`, extra: title };
  }
  if (level === 'over') {
    const title = `${categoryName} is ${over} over budget`;
    return { title, body: `${spent} spent of your ${limit} monthly budget.`, extra: title };
  }
  const title = `${categoryName}: ${left} left in your budget`;
  return {
    title,
    body: `${spent} of ${limit} used${daysLeft ? `, with ${plural(daysLeft, 'day')} to go` : ''}.`,
    extra: title,
  };
}

/** A category well past its total for last month. `ended` names both months once the later one is over. */
export function spikeCopy(
  categoryName: string,
  pctLabel: string,
  ended?: { month: string; before: string }
): NotificationText {
  if (ended) {
    const title = `${categoryName} was up ${pctLabel} in ${ended.month}`;
    return { title, body: `More than you spent on it in all of ${ended.before}.`, extra: title };
  }
  const title = `${categoryName} is up ${pctLabel} on last month`;
  return { title, body: 'Already above what you spent on it in all of last month.', extra: title };
}
