import { categorySentence, parentNameOf } from '@/lib/categoryLabel';
import { getLaterInMonth } from '@/db/laterInMonth';
import { listAccounts, listCategories, listMostUsedExpenseCategories } from '@/db/ledger';
import {
  getRangeComparison,
  findTopGrowingCategory,
  getMonthPaceInputs,
  getMonthToDateComparison,
  getCarryInMinor,
  getOlderMoney,
  getStillToPayThisMonth,
  getSetAside,
} from '@/db/reports';
import { listCardCycles } from '@/db/cardCycles';
import { getNextDueInstallment, listUnpaidEmis } from '@/db/loans';
import { listRecurringRules } from '@/db/recurring';
import { getDefaultCurrency, getHideSensitiveAmounts } from '@/db/settings';
import { recurringRulesInCurrency } from '@/lib/recurringScope';
import { formatMaskableMoney, formatMoneyDisplay } from '@/lib/money';
import { BRAND } from '@/theme/brand';
import { CURRENT_PERIOD, periodRange, previousPeriodRange } from '@/lib/period';
import { roundedMinor } from '@/lib/round';
import { openCardBills } from '@/lib/cardCycle';
import { isSavingsEntry, privateComparison } from '@/lib/privateSummary';
import { savingsRatePct } from '@/lib/savingsRate';
import { dueDateLabel } from '@/lib/dueDate';
import { emiName } from '@/lib/emiName';
import { accountIcon, savingsAccountIdsOf } from '@/lib/account';
import { addDaysToIsoDate, toLocalIsoDate } from '@/lib/date';
import { advanceOccurrence, runDates } from '@/lib/recurrence';
import { monthPace } from '@/lib/pace';
import { heroSlices, takeSetAside, withoutSavings, HeroSlices } from '@/features/home/heroSlices';
import type { Account, RecurringRule } from '@/types';
import { suuLine } from './suuLine';
import { widgetColor } from './widgetTheme';

/**
 * Every widget's data source, one function per widget, each the same query/derivation as the matching in-app
 * screen. Runs in `widgetTaskHandler` (headless JS, no hooks) and in the foreground (see `notifyWidgets.ts`).
 */

/**
 * `refreshAllWidgets()` fires every widget's data function in one tick and several need the same query,
 * so calls within a short window share one promise; a genuinely later refresh still sees fresh data.
 */
function coalesced<A extends unknown[], T>(
  fn: (...args: A) => Promise<T>,
  keyOf: (...args: A) => string = () => '',
  windowMs = 2000
): (...args: A) => Promise<T> {
  let pending: { at: number; key: string; promise: Promise<T> } | null = null;
  return (...args: A) => {
    const now = Date.now();
    const key = keyOf(...args);
    if (pending && pending.key === key && now >= pending.at && now - pending.at < windowMs)
      return pending.promise;
    const promise = fn(...args);
    const entry = { at: now, key, promise };
    pending = entry;
    // A transient failure (cold-start migration, one-off query hiccup) must not be replayed to every other
    // widget in the burst: clear the cache on rejection so the next call retries independently.
    promise.catch(() => {
      if (pending === entry) pending = null;
    });
    return promise;
  };
}

// Keyed by the month asked for, so a widget built for a given `now` never reuses another month's comparison.
const getMonthComparisonOnce = coalesced(
  (now: Date) =>
    // Up to today, as on Home: what is entered for later has not happened yet.
    getRangeComparison(
      { start: periodRange(CURRENT_PERIOD, now).start, end: toLocalIsoDate(now) },
      previousPeriodRange(CURRENT_PERIOD, now),
      'month'
    ),
  (now) => toLocalIsoDate(now)
);

export interface ThisMonthWidgetData {
  /** "September". */
  monthLabel: string;
  /** Days after today left in the month; 0 on its last day. */
  daysLeft: number;
  spentMinor: number;
  /** Moved to savings; 0 and unused while `hideSavings` (the figure never reaches the widget). */
  savedMinor: number;
  /** "Hide savings & investment amounts" is on: no Saved figure, no savings segment. */
  hideSavings: boolean;
  /** Home's "after bills": carried over + income − spent − moved to savings − bills still due; can be negative. */
  freeMinor: number;
  /** Something is kept for goals or goes to savings later this month; already off freeMinor. */
  hasSetAside?: boolean;
  /** Nothing came in or went out on balance, only a refund past the month's spending. */
  refundOnly?: boolean;
  /** Actual outstanding bills, before the month line caps their share. */
  dueMinor: number;
  slices: HeroSlices;
  /** Home's "On pace for about … by …" line, from the 5th on. */
  pace: { projectedMinor: number; byLabel: string } | null;
  primary: string;
}

/** Home's month card, for today's month: the same figures ThisMonthHero shows. */
export async function getThisMonthWidgetData(now: Date = new Date()): Promise<ThisMonthWidgetData> {
  const today = toLocalIsoDate(now);
  const hideSavings = await getHideSensitiveAmounts();
  const [rawCmp, paceIn, later] = await Promise.all([
    getMonthComparisonOnce(now),
    getMonthPaceInputs(today, hideSavings),
    getLaterInMonth(today, hideSavings),
  ]);
  // What earlier months left over, and bills still due this month: Home's card counts both, so the widget does.
  const range = periodRange(CURRENT_PERIOD, now);
  const [carryRaw, dueRaw, older, aside] = await Promise.all([
    getCarryInMinor(range.start, hideSavings),
    getStillToPayThisMonth(today, hideSavings),
    getOlderMoney({ start: range.start, end: today }, hideSavings),
    getSetAside(today, hideSavings),
  ]);
  const carryMinor = roundedMinor(carryRaw);
  // As on Home: spending entered for later this month is still to come.
  const dueMinor = roundedMinor(dueRaw) + roundedMinor(later.spentMinor);
  // As on Home: with savings hidden, spending in savings/investment categories leaves the figures, or the
  // widget's Spent would differ from Home's by exactly the hidden amount.
  const cmp = privateComparison(rawCmp, hideSavings);
  const incomeMinor = roundedMinor(cmp.current.incomeMinor);
  const spentMinor = roundedMinor(cmp.current.expenseMinor);
  const savedMinor = roundedMinor(cmp.current.savingsContributionMinor ?? 0);
  // As on Home: refunds past the month's spending are money back to spend.
  const refundOver = roundedMinor(cmp.current.excessRefundMinor ?? 0);
  const setAsideMinor = roundedMinor(aside.goalsMinor) + roundedMinor(aside.comingMinor + later.savedMinor);
  const afterSetAside = takeSetAside(
    carryMinor + incomeMinor - spentMinor + refundOver - savedMinor + roundedMinor(older.usedMinor),
    setAsideMinor,
    roundedMinor(older.leftMinor),
    { dueMinor, savedMinor, olderUsedMinor: roundedMinor(older.usedMinor) }
  );
  const pool = incomeMinor + Math.max(0, carryMinor) || Math.max(0, -savedMinor);
  const slices = heroSlices(pool, spentMinor, savedMinor, dueMinor, setAsideMinor);
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  const paceMinor = monthPace({
    spentMinor: cmp.current.expenseMinor,
    ...paceIn,
    dueRestOfMonthMinor: paceIn.dueRestOfMonthMinor + later.spentMinor,
    today,
  });
  return {
    monthLabel: now.toLocaleDateString(undefined, { month: 'long' }),
    daysLeft: monthEnd.getDate() - now.getDate(),
    spentMinor,
    savedMinor: hideSavings ? 0 : savedMinor,
    hideSavings,
    // Home's "after bills": what's free to use (carried over + income − spent − saved, but for savings from older money)
    // less what is set aside and bills still due.
    dueMinor,
    refundOnly: !slices.hasIncome && spentMinor === 0 && refundOver > 0,
    hasSetAside: setAsideMinor > 0,
    freeMinor: afterSetAside.surplusMinor - dueMinor,
    slices: hideSavings ? withoutSavings(slices) : slices,
    pace:
      paceMinor != null
        ? {
            projectedMinor: paceMinor,
            byLabel: monthEnd.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }),
          }
        : null,
    primary: BRAND.primary,
  };
}

interface QuickAddCategory {
  id: string;
  name: string;
  icon: string;
  color: string;
}

export interface QuickAddWidgetData {
  primary: string;
  categories: QuickAddCategory[];
}

/** How far back Quick Add looks for the categories you use most. */
const QUICK_ADD_LOOKBACK_DAYS = 90;
const QUICK_ADD_CATEGORY_COUNT = 4;

/** Quick Add's shortcuts: your four most-used expense categories of the last 90 days. */
export async function getQuickAddWidgetData(now: Date = new Date()): Promise<QuickAddWidgetData> {
  const since = new Date(now);
  since.setDate(since.getDate() - QUICK_ADD_LOOKBACK_DAYS);
  const cats = await listMostUsedExpenseCategories(QUICK_ADD_CATEGORY_COUNT, toLocalIsoDate(since));
  return {
    primary: BRAND.primary,
    categories: cats.map((c) => ({ id: c.id, name: c.name, icon: c.icon, color: c.color || BRAND.primary })),
  };
}

export interface SuuWidgetData {
  line: string;
  /** Suu's one dot, in the logo's colour as in the app. */
  dot: string;
  /** For the same deep action ink used in the app. */
  primary: string;
}

export async function getSuuWidgetData(now: Date = new Date()): Promise<SuuWidgetData> {
  // Month so far against the same days of last month: a part month always looks lower than a whole one.
  const [rawCmp, hideSavings] = await Promise.all([getMonthToDateComparison(now), getHideSensitiveAmounts()]);
  const cmp = privateComparison(rawCmp, hideSavings);
  const incomeMinor = roundedMinor(cmp.current.incomeMinor);
  const expenseMinor = roundedMinor(cmp.current.expenseMinor);
  const savingsPct = savingsRatePct(incomeMinor - expenseMinor, incomeMinor);
  const topGrowing = findTopGrowingCategory(cmp.current.categoryBreakdown, cmp.previous.categoryBreakdown);
  const line = suuLine(
    // The raw figure: a hidden salary is not "no income".
    rawCmp.current.incomeMinor > 0 ? savingsPct : null,
    cmp.expenseChangePct ?? null,
    topGrowing?.name ?? null,
    hideSavings,
    cmp.current.incomeMinor !== rawCmp.current.incomeMinor
  );
  return { line, dot: BRAND.dot, primary: BRAND.primary };
}

export interface NextDueWidgetData {
  title: string;
  subtitle: string;
  amountMinor: number;
  /** '-' for an EMI (only borrowed loans reach here: money you lent comes back to you), a card bill or an expense rule. */
  sign: '+' | '-';
  /** Where the click should deep-link to — Loans for an EMI, Recurring for a rule or a card bill. */
  route: '/loans' | '/recurring';
  /** The due date, for the date tile: "01" over "OCT". */
  dateIso: string;
  /** The date tile's colour: the logo's sky for an EMI or a card bill, the category's for a rule. */
  tint: string;
}

interface DueCandidate extends NextDueWidgetData {
  sortDate: string;
}

/** Something this many days late gives way to what is due next, or one old entry would hold the widget for good. */
const NEXT_DUE_LATE_DAYS = 7;

/** The dates of a rule worth showing: the latest one already due, if any, and the first still to come. */
function dueDatesOf(rule: RecurringRule, today: string): string[] {
  const due = runDates({ ...rule, endDate: rule.endDate ?? null }, today);
  const latest = due.at(-1);
  if (!latest) return [rule.nextRunDate];
  const next = advanceOccurrence(rule, latest);
  return rule.endDate && next > rule.endDate ? [latest] : [latest, next];
}

export async function getNextDueWidgetData(): Promise<NextDueWidgetData | null> {
  const today = toLocalIsoDate(new Date());
  const [dueEmis, nextEmi, allRules, categories, hideAmounts, accounts, currency, cards] = await Promise.all([
    listUnpaidEmis(today),
    getNextDueInstallment(addDaysToIsoDate(today, 1)),
    listRecurringRules(),
    listCategories(),
    getHideSensitiveAmounts(),
    listAccounts(),
    getDefaultCurrency(),
    listCardCycles(),
  ]);
  // Amounts here print in the default currency, so a rule on another currency's account is left out, as on Home.
  const rules = recurringRulesInCurrency(allRules, accounts, currency);
  const categoriesById = new Map(categories.map((c) => [c.id, c]));
  const savingsIds = savingsAccountIdsOf(accounts);

  const lateFrom = addDaysToIsoDate(today, -NEXT_DUE_LATE_DAYS);

  const candidates: DueCandidate[] = [];
  // As for a scheduled entry: the latest EMI already due on each loan, then the first still to come.
  const latestDue = new Map(dueEmis.map((emi) => [emi.loanId, emi]));
  for (const nextDue of [...latestDue.values(), ...(nextEmi ? [nextEmi] : [])]) {
    candidates.push({
      title: emiName(nextDue.counterparty),
      subtitle: dueDateLabel(nextDue.dueDate),
      amountMinor: nextDue.emiAmountMinor,
      sign: '-',
      route: '/loans',
      dateIso: nextDue.dueDate,
      sortDate: nextDue.dueDate,
      tint: BRAND.primary,
    });
  }
  for (const bill of openCardBills(cards.filter((c) => c.currency === currency))) {
    candidates.push({
      title: `${bill.accountName} bill`,
      subtitle: dueDateLabel(bill.dueDate),
      amountMinor: bill.leftToPayMinor,
      sign: '-',
      route: '/recurring',
      dateIso: bill.dueDate,
      sortDate: bill.dueDate,
      tint: BRAND.primary,
    });
  }
  for (const rule of rules) {
    // A transfer rule has no single counterparty/category to lead with; Home's Upcoming shows two account
    // names, which don't fit this widget's one title line, so it's left out rather than half-labelled.
    if (!rule.active || rule.type === 'transfer') continue;
    // With savings hidden, the home screen mustn't show a SIP the app itself masks.
    if (hideAmounts && isSavingsEntry(rule, categoriesById, savingsIds)) continue;
    const cat = rule.categoryId ? categoriesById.get(rule.categoryId) : undefined;
    for (const date of dueDatesOf(rule, today))
      candidates.push({
        title:
          rule.note || (cat ? categorySentence(cat.name, parentNameOf(cat.id, categoriesById)) : 'Scheduled'),
        subtitle: dueDateLabel(date),
        amountMinor:
          date === rule.nextRunDate ? (rule.nextAmountMinor ?? rule.amountMinor) : rule.amountMinor,
        sign: rule.type === 'income' ? '+' : '-',
        route: '/recurring',
        dateIso: date,
        sortDate: date,
        tint: cat?.color ?? BRAND.primary,
      });
  }
  // Soonest date wins, same ordering Home's own merge uses, passing over what has been late for long.
  candidates.sort((a, b) => (a.sortDate < b.sortDate ? -1 : a.sortDate > b.sortDate ? 1 : 0));

  const top = candidates.find((c) => c.sortDate >= lateFrom) ?? candidates[0];
  if (!top) return null;
  const { sortDate: _sortDate, ...item } = top;
  const late = candidates.filter((c) => c !== top && c.sortDate < today).length;
  if (late === 0) return item;
  return {
    ...item,
    subtitle: `${item.subtitle} · ${late} ${top.sortDate < today ? 'more' : 'overdue'}`,
  };
}

interface AccountWidgetRow {
  name: string;
  /** "Credit card", "Bank" — the account's type, spelled out. */
  typeLabel: string;
  icon: string;
  /** The colour family, the same as Home's account cards. */
  hue: string;
  /** Already formatted — in the account's own currency, and masked exactly when the in-app balance would be. */
  balanceText: string;
  negative: boolean;
}

export interface AccountsWidgetData {
  accounts: AccountWidgetRow[];
  /** Every account added up — only when they share one currency and nothing is hidden. */
  totalText: string | null;
}

/** The colour family an account is tinted in, by type — the same as Home's account cards. */
export function accountWidgetHue(type: Account['type'], primary: string, secondary: string): string {
  switch (type) {
    case 'cash':
      return widgetColor.flatLime;
    case 'wallet':
      return secondary;
    case 'credit_card':
      return widgetColor.idGoldDeep;
    case 'savings':
      return widgetColor.idCoralDeep;
    default:
      return primary;
  }
}

export async function getAccountsWidgetData(): Promise<AccountsWidgetData> {
  const [accounts, hideAmounts] = await Promise.all([listAccounts(), getHideSensitiveAmounts()]);
  const hidden = (a: Account) => hideAmounts && a.type === 'savings';
  const rows: AccountWidgetRow[] = accounts.slice(0, 3).map((a) => ({
    name: a.name,
    typeLabel: a.investment
      ? 'Investment'
      : a.type.charAt(0).toUpperCase() + a.type.slice(1).replace('_', ' '),
    icon: accountIcon(a.type, a.investment),
    hue: accountWidgetHue(a.type, BRAND.primary, BRAND.secondary),
    // Same rule as Home's account cards: the account's own currency, and a
    // savings balance masked when "hide savings & investment amounts" is on.
    balanceText: formatMaskableMoney(a.currentBalanceMinor, {
      currency: a.currency,
      masked: hidden(a),
    }).replace(/^-/, '−'),
    negative: !hidden(a) && a.currentBalanceMinor < 0,
  }));
  const currencies = new Set(accounts.map((a) => a.currency));
  const totalText =
    accounts.length > 1 && currencies.size === 1 && !accounts.some(hidden)
      ? formatMoneyDisplay(
          accounts.reduce((sum, a) => sum + a.currentBalanceMinor, 0),
          accounts[0].currency
        )
      : null;
  return { accounts: rows, totalText };
}
