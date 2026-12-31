import { getDb } from './client';
import { toLocalIsoDate } from '@/lib/date';
import { shortMonth } from '@/lib/dateLabels';
import { getDefaultCurrency } from './settings';
import { valuationAdjSql } from './valuationSql';
import { SPEND_ROWS, SPEND_AMOUNT, INCOME_ROWS, PUBLIC_CATEGORY_FAMILY } from './spendSql';

const toIso = toLocalIsoDate;

export interface TrendPoint {
  label: string;
  totalMinor: number;
  /** Before tracking started and future slots are unavailable, rather than zero spending. */
  recorded?: boolean;
  month?: string;
}

/** The last `months` calendar months ending at `reference`'s, oldest first, with the `YYYY-MM` key and short label. */
function monthSlots(months: number, reference: Date): { ym: string; label: string }[] {
  const slots: { ym: string; label: string }[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(reference.getFullYear(), reference.getMonth() - i, 1);
    slots.push({
      ym: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
      label: shortMonth(toIso(d)),
    });
  }
  return slots;
}

export interface CashFlowPoint {
  label: string;
  incomeMinor: number;
  expenseMinor: number;
  recorded?: boolean;
  month?: string;
}

/** Income and spending per calendar month for the last `months` months (oldest first), same rules as getPeriodSummary. */
export async function getMonthlyCashFlow(
  months = 7,
  reference: Date = new Date(),
  excludeSensitive = false
): Promise<CashFlowPoint[]> {
  const db = await getDb();
  const currency = await getDefaultCurrency();
  const todayIso = toIso(new Date());

  const sensitive = excludeSensitive ? ` AND ${PUBLIC_CATEGORY_FAMILY}` : '';
  // Only the months shown are summed: reading the whole ledger for seven bars made this grow with every entry
  // (48 ms at 100,000 entries, in the Reports load). The first month with data, which marks the months before it as
  // not recorded, comes from its own cheap lookup of the earliest entry.
  const startIso = toIso(new Date(reference.getFullYear(), reference.getMonth() - (months - 1), 1));
  const rows = await db.getAllAsync<{ ym: string; income: number; expense: number }>(
    `SELECT strftime('%Y-%m', t.date) as ym,
       SUM(CASE WHEN ${INCOME_ROWS} THEN t.amount_minor ELSE 0 END) as income,
       SUM(CASE WHEN ${SPEND_ROWS} THEN ${SPEND_AMOUNT} ELSE 0 END) as expense
     FROM transactions t
     JOIN accounts a ON a.id = t.account_id
     WHERE (${INCOME_ROWS} OR ${SPEND_ROWS}) AND a.currency = ? AND t.date >= ? AND t.date <= ?${sensitive}
     GROUP BY ym`,
    [currency, startIso, todayIso]
  );
  const earliest = await db.getFirstAsync<{ first: string | null }>(
    `SELECT MIN(t.date) AS first
     FROM transactions t
     JOIN accounts a ON a.id = t.account_id
     WHERE (${INCOME_ROWS} OR ${SPEND_ROWS}) AND a.currency = ? AND t.date <= ?${sensitive}`,
    [currency, todayIso]
  );
  const byMonth = new Map(rows.map((r) => [r.ym, r]));
  const firstMonth = earliest?.first?.slice(0, 7);
  return monthSlots(months, reference).map(({ ym, label }) => ({
    label,
    month: ym,
    recorded: firstMonth != null && ym >= firstMonth && ym <= todayIso.slice(0, 7),
    incomeMinor: byMonth.get(ym)?.income ?? 0,
    expenseMinor: Math.max(0, byMonth.get(ym)?.expense ?? 0),
  }));
}

export interface CategoryTrack {
  categoryId: string;
  name: string;
  color: string;
  /** Spending per calendar month, oldest first; one entry for each of the months asked for. */
  totalsMinor: number[];
}

/** Spending per top-level category per month for the last `months` months, rolled up like getPeriodSummary's breakdown. */
export async function getCategoryMonthlyTotals(
  months = 7,
  reference: Date = new Date(),
  excludeSensitive = false
): Promise<CategoryTrack[]> {
  const db = await getDb();
  const currency = await getDefaultCurrency();
  const startIso = toIso(new Date(reference.getFullYear(), reference.getMonth() - (months - 1), 1));

  const rows = await db.getAllAsync<{
    categoryId: string;
    name: string;
    color: string;
    ym: string;
    total: number;
  }>(
    `SELECT top.id as categoryId, top.name as name, top.color as color,
       strftime('%Y-%m', t.date) as ym, SUM(${SPEND_AMOUNT}) as total
     FROM transactions t
     JOIN categories c ON c.id = t.category_id
     JOIN categories top ON top.id = COALESCE(c.parent_id, c.id)
     JOIN accounts a ON a.id = t.account_id
     WHERE ${SPEND_ROWS} AND a.currency = ? AND t.date >= ? AND t.date <= ?${excludeSensitive ? ` AND ${PUBLIC_CATEGORY_FAMILY}` : ''}
     GROUP BY top.id, ym`,
    [currency, startIso, toIso(new Date())]
  );
  const slots = monthSlots(months, reference);
  const slotOf = new Map(slots.map((s, i) => [s.ym, i]));
  const tracks = new Map<string, CategoryTrack>();
  for (const r of rows) {
    const at = slotOf.get(r.ym);
    if (at === undefined) continue;
    let track = tracks.get(r.categoryId);
    if (!track) {
      track = {
        categoryId: r.categoryId,
        name: r.name,
        color: r.color,
        totalsMinor: new Array<number>(months).fill(0),
      };
      tracks.set(r.categoryId, track);
    }
    track.totalsMinor[at] = Math.max(0, r.total);
  }
  return [...tracks.values()].filter((t) => t.totalsMinor.some((v) => v > 0));
}

export interface NetWorthPoint {
  label: string;
  netWorthMinor: number;
  month?: string;
  recorded?: boolean;
}

/**
 * A borrowed loan's outstanding balance is a liability (subtracted from net worth); a lent loan's is an asset
 * (added). Pure so the sign logic in getNetWorthTrend is testable without a database.
 */
export function loanNetWorthContribution(
  direction: 'borrowed' | 'lent',
  principalMinor: number,
  paidPrincipalMinor: number,
  /**
   * Tracked value of what a *borrowed* loan financed (home, vehicle); 0 = count the full outstanding debt.
   * When set, the contribution is net equity (asset − owed). Never applied to `lent` loans: just a receivable.
   */
  assetValueMinor = 0
): number {
  const outstanding = Math.max(0, principalMinor - paidPrincipalMinor);
  if (direction === 'lent') return outstanding;
  return assetValueMinor - outstanding;
}

/**
 * The "Tracked balance" total You shows (TrackedCard adds the same parts): default-currency account balances
 * + loans' net-worth contribution + net friends balance. A closed loan has no debt/receivable, but the
 * tracked asset financed by a borrowed loan remains owned after repayment.
 */
export function computeTrackedBalance(input: TrackedBalanceInput): number {
  const parts = trackedBalanceParts(input);
  return parts.accountsMinor + parts.loansMinor + parts.peopleMinor;
}

interface TrackedBalanceInput {
  accounts: { currency: string; currentBalanceMinor: number }[];
  loans: {
    direction: 'borrowed' | 'lent';
    status: 'active' | 'closed' | 'defaulted';
    outstandingPrincipalMinor: number;
    assetValueMinor: number | null;
    /** YYYY-MM-DD. */
    startDate?: string;
  }[];
  people: { balanceMinor: number }[];
  defaultCurrency: string;
}

export interface TrackedBalanceParts {
  /** Default-currency account balances. */
  accountsMinor: number;
  /** Loan equity/receivables, including tracked assets retained after a borrowed loan closes. */
  loansMinor: number;
  /** The net of every friends-and-family balance. */
  peopleMinor: number;
}

/**
 * The three terms computeTrackedBalance adds up — Profile shows them as a sum. A loan that starts on a later day is left
 * out until then, as the money it brings is left out of its account, and as getNetWorthTrend does.
 */
export function trackedBalanceParts(input: TrackedBalanceInput): TrackedBalanceParts {
  const today = toIso(new Date());
  return {
    accountsMinor: input.accounts
      .filter((a) => a.currency === input.defaultCurrency)
      .reduce((sum, a) => sum + a.currentBalanceMinor, 0),
    loansMinor: input.loans.reduce((sum, l) => {
      if (l.startDate && l.startDate > today) return sum;
      if (l.status === 'closed') return sum + (l.direction === 'borrowed' ? (l.assetValueMinor ?? 0) : 0);
      return (
        sum + loanNetWorthContribution(l.direction, l.outstandingPrincipalMinor, 0, l.assetValueMinor ?? 0)
      );
    }, 0),
    peopleMinor: input.people.reduce((sum, p) => sum + p.balanceMinor, 0),
  };
}

/**
 * Net worth at each of the last `months` month-ends (latest = `reference`), cut off at that date. Transfers
 * between two counted accounts net to zero; one with an archived account moves only its counted side, so the
 * latest point is what the accounts add up to (money moved out of an account before closing it). A paid installment
 * with no `paid_date` is dated by its `due_date`. The month in progress stops at today, as the balances on You do, even
 * when `reference` is its last day (Reports asks for the whole period).
 */
export async function getNetWorthTrend(months = 6, reference: Date = new Date()): Promise<NetWorthPoint[]> {
  const db = await getDb();
  const currency = await getDefaultCurrency();

  const cutoffs = Array.from({ length: months }, (_, k) => {
    const i = months - 1 - k;
    return i === 0 ? reference : new Date(reference.getFullYear(), reference.getMonth() - i + 1, 0);
  });

  const todayIso = toIso(new Date());
  const thisMonth = todayIso.slice(0, 7);
  // What is dated later this month sorts after this month's own total and before the next month's.
  const monthOf = (date: string) =>
    `CASE WHEN ${date} > '${todayIso}' AND substr(${date}, 1, 7) = '${thisMonth}' THEN '${thisMonth}~' ELSE substr(${date}, 1, 7) END`;

  // One grouped pass over the ledger, not one full re-sum per month. Archived accounts are excluded to match
  // listAccounts()'s default, else they'd count toward Net Worth after vanishing from the Accounts tab's total.
  // Account by account, each from its covering index (see ledgerFlowSql on the plus).
  const monthlyNet = await db.getAllAsync<{ ym: string; net: number }>(
    `SELECT ym, SUM(net) AS net FROM (
       SELECT ${monthOf('t.date')} AS ym,
         SUM(CASE t.type WHEN 'income' THEN t.amount_minor ELSE -t.amount_minor END) AS net
       FROM accounts a CROSS JOIN transactions t ON t.account_id = a.id
       WHERE a.currency = ? AND a.archived = 0 AND t.type IN ('income', 'expense') AND +t.date <= ?
       GROUP BY ym
       UNION ALL
       SELECT ${monthOf('t.date')}, t.amount_minor
       FROM accounts gone CROSS JOIN transactions t ON t.account_id = gone.id
       JOIN accounts a ON a.id = t.to_account_id
       WHERE gone.archived = 1 AND a.currency = ? AND a.archived = 0 AND t.type = 'transfer' AND +t.date <= ?
       UNION ALL
       SELECT ${monthOf('t.date')}, -t.amount_minor
       FROM accounts gone CROSS JOIN transactions t ON t.to_account_id = gone.id
       JOIN accounts a ON a.id = t.account_id
       WHERE gone.archived = 1 AND a.currency = ? AND a.archived = 0 AND t.type = 'transfer' AND +t.date <= ?
       UNION ALL
       SELECT ${monthOf('b.date')}, b.amount_minor
       FROM balance_corrections b JOIN accounts a ON a.id = b.account_id
       WHERE a.currency = ? AND a.archived = 0 AND b.date <= ?
     ) GROUP BY ym`,
    [
      currency,
      toIso(reference),
      currency,
      toIso(reference),
      currency,
      toIso(reference),
      currency,
      toIso(reference),
    ]
  );
  const openingRow = await db.getFirstAsync<{ total: number | null }>(
    'SELECT COALESCE(SUM(opening_balance_minor), 0) AS total FROM accounts WHERE currency = ? AND archived = 0',
    [currency]
  );

  // Everything else is read for all the month-ends at once: a query per month made this 23 trips through the queue
  // for seven points, and 38 for a year's.
  const cutoffIsos = cutoffs
    .map(toIso)
    .map((day) => (day.startsWith(thisMonth) && day > todayIso ? todayIso : day));
  const monthEnds = `month_ends(k, day) AS (VALUES ${cutoffIsos.map((_, k) => `(${k}, ?)`).join(', ')})`;
  const valuedAndOwed = await db.getAllAsync<{ k: number; valuation: number | null; people: number | null }>(
    `WITH ${monthEnds}
     SELECT m.k AS k,
       (SELECT SUM(${valuationAdjSql('a', 'm.day')}) FROM accounts a
         WHERE a.tracked = 1 AND a.currency = ? AND a.archived = 0) AS valuation,
       (SELECT SUM(e.amount_minor) FROM person_ledger_entries e
         LEFT JOIN transactions t ON t.id = e.transaction_id
         LEFT JOIN accounts a ON a.id = t.account_id
         WHERE e.date <= m.day AND (e.transaction_id IS NULL OR a.currency = ?)) AS people
     FROM month_ends m`,
    [...cutoffIsos, currency, currency]
  );
  const loanRows = await db.getAllAsync<{
    k: number;
    direction: string;
    principal_minor: number;
    paid_principal: number | null;
    asset_value_minor: number | null;
  }>(
    // A prepayment reduces principal but isn't a loan_payments row; without the second SUM its cash left
    // the accounts total while the debt never dropped (phantom debt forever). Correcting a loan to the bank's
    // figure moves what is owed from the day it was corrected.
    `WITH ${monthEnds}
     SELECT m.k AS k, l.direction as direction, l.principal_minor as principal_minor, l.asset_value_minor as asset_value_minor,
       (SELECT COALESCE(SUM(lp.principal_component_minor), 0) FROM loan_payments lp
         WHERE lp.loan_id = l.id AND lp.status = 'paid' AND COALESCE(lp.paid_date, lp.due_date) <= m.day) +
       (SELECT COALESCE(SUM(pt.amount_minor), 0) FROM transactions pt
         WHERE pt.loan_id = l.id AND pt.loan_tx_kind = 'prepayment' AND pt.date <= m.day) -
       (SELECT COALESCE(SUM(lc.owed_change_minor), 0) FROM loan_changes lc
         WHERE lc.loan_id = l.id AND lc.date <= m.day) as paid_principal
     FROM month_ends m JOIN loans l ON l.start_date <= m.day`,
    cutoffIsos
  );
  const extraMinor = new Array<number>(months).fill(0);
  for (const row of valuedAndOwed) extraMinor[row.k] += (row.valuation ?? 0) + (row.people ?? 0);
  for (const row of loanRows) {
    extraMinor[row.k] += loanNetWorthContribution(
      row.direction as 'borrowed' | 'lent',
      row.principal_minor,
      row.paid_principal ?? 0,
      row.asset_value_minor ?? 0
    );
  }

  // The last point is "Now" only when the window ends in the month in progress; ending in a past month (Reports
  // on October, or on last year) it is that month, named like the rest.
  const today = new Date();
  const endsNow =
    reference.getFullYear() === today.getFullYear() && reference.getMonth() === today.getMonth();
  return cutoffIsos.map((cutoffIso, k) => {
    const cutoffMonth = cutoffIso.slice(0, 7);
    let ledgerNet = 0;
    for (const row of monthlyNet) if (row.ym <= cutoffMonth) ledgerNet += row.net;
    return {
      label: endsNow && k === months - 1 ? 'Now' : shortMonth(cutoffIso),
      netWorthMinor: (openingRow?.total ?? 0) + ledgerNet + extraMinor[k],
    };
  });
}

/**
 * Spending per calendar month ('YYYY-MM' → minor units, default currency), and the first month with any entry.
 * Feeds the period picker, which shows what each month cost and fades the months before your first entry. Entries dated
 * after today wait for their day, as in that month's own figures.
 */
export async function getSpendByMonth(
  excludeSensitive = false
): Promise<{ byMonth: Map<string, number>; firstMonth: string | null }> {
  const db = await getDb();
  const currency = await getDefaultCurrency();
  // CROSS keeps the entries first, so they come from the covering index by date rather than a lookup of each row.
  const rows = await db.getAllAsync<{ month: string; total: number }>(
    `SELECT substr(t.date, 1, 7) AS month,
            SUM(CASE WHEN ${SPEND_ROWS} THEN ${SPEND_AMOUNT} ELSE 0 END) AS total
     FROM transactions t
     CROSS JOIN accounts a ON a.id = t.account_id
     WHERE a.currency = ? AND t.date <= ?${excludeSensitive ? ` AND ${PUBLIC_CATEGORY_FAMILY}` : ''}
     GROUP BY month
     ORDER BY month`,
    [currency, toIso(new Date())]
  );
  return {
    // A month of refunds never shows as negative spending.
    byMonth: new Map(rows.map((r) => [r.month, Math.max(0, r.total)])),
    firstMonth: rows[0]?.month ?? null,
  };
}
