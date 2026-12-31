/**
 * A big ledger on real SQLite (20,000 entries over three years, seven accounts, loans, budgets, goals), in every normal
 * test run. It pins three things the screens depend on as a ledger grows: that figures still equal an independent
 * recomputation from the raw rows (so an optimisation cannot change a total), that each screen's load stays within
 * its number of database round-trips (on the phone every one waits its turn in a single queue, so a new query per
 * row, or per month, is felt), and that a load stays far inside a generous time (a lost index shows up as seconds).
 * The sharper timing, and 100,000-entry runs, are in loadPerf.test.ts (PERF=1).
 */
import { createRealDataTestDb } from '@/test-support/realDataTestDb';

const mockRaw = createRealDataTestDb();
const mockStats = { calls: 0, rows: 0 };
const mockAsked: { sql: string; params: unknown[] }[] = [];
const counted = <T>(fn: () => Promise<T>) => {
  mockStats.calls++;
  return fn();
};
const mockTestDb = {
  getFirstAsync: <T>(sql: string, p?: unknown[]) => counted(() => mockRaw.getFirstAsync<T>(sql, p)),
  getAllAsync: <T>(sql: string, p?: unknown[]) =>
    counted(async () => {
      mockAsked.push({ sql, params: p ?? [] });
      const rows = await mockRaw.getAllAsync<T>(sql, p);
      mockStats.rows += rows.length;
      return rows;
    }),
  runAsync: (sql: string, p?: unknown[]) =>
    counted(() => mockRaw.runAsync(sql, p).finally(require('@/db/dataVersion').bumpDataVersion)),
  execAsync: (sql: string) =>
    counted(() => mockRaw.execAsync(sql).finally(require('@/db/dataVersion').bumpDataVersion)),
  withTransactionAsync: (fn: (tx: typeof mockRaw) => Promise<void>) =>
    counted(() => mockRaw.withTransactionAsync(fn).finally(require('@/db/dataVersion').bumpDataVersion)),
  exclusiveAsync: <T>(fn: (db: typeof mockRaw) => Promise<T>) => counted(() => fn(mockRaw)),
};
jest.mock('@/db/client', () => ({ ...jest.requireActual('@/db/client'), getDb: async () => mockTestDb }));
jest.mock('expo-sqlite', () => ({}));
jest.mock('expo-file-system', () => ({}));
jest.mock('@/lib/notifications', () => ({ rebuildNotifications: async () => true }));

import { seedLedger } from './seedLedger';
import { trackDataVersion } from '@/db/dataVersion';
import { clearReadCache } from '@/db/readCache';
import { resetSettingsCache, setDefaultCurrency } from '@/db/settings';
import {
  countTransactions,
  getRepeatEntries,
  listAccounts,
  listCategories,
  listMostUsedExpenseCategories,
  listTransactions,
} from '@/db/ledger';
import { listLoans, getLoanProgress } from '@/db/loans';
import { listRecurringRules } from '@/db/recurring';
import { listCardCycles } from '@/db/cardCycles';
import { listBudgetsForMonth } from '@/db/budgets';
import { listSavingsGoals } from '@/db/savingsGoals';
import { listPeople } from '@/db/people';
import {
  getRangeComparison,
  getCarryInMinor,
  getOlderMoney,
  getSetAside,
  getTodaySpend,
  getMonthPaceInputs,
  getStillToPayThisMonth,
  getStillToPayParts,
  getPeriodSummary,
  getDailyGoalStreakSeries,
  getNetWorthTrend,
  getMonthlyCashFlow,
  getCategoryMonthlyTotals,
  getDailyExpenseTotals,
} from '@/db/reports';
import { getTidyUpReport, findStartingBalances } from '@/db/tidyUp';
import { findMonthlyPatterns, findUnscheduledSubscriptions } from '@/db/subscriptions';
import { purchaseMatches } from '@/db/wishlist';
import { loadNeedsYou } from '@/features/home/needsYouData';
import { runOlderMoney, type MonthMoney } from '@/db/setAside';
import { INCOME_ROWS, PUBLIC_CATEGORY_FAMILY, SPEND_AMOUNT, SPEND_ROWS } from '@/db/spendSql';
import { periodRange, previousPeriodRange, CURRENT_PERIOD } from '@/lib/period';
import { addDaysToIsoDate, addMonthsToIsoDate, toLocalIsoDate } from '@/lib/date';

const ENTRIES = 20000;
const range = periodRange(CURRENT_PERIOD);

async function loadWithStats(load: () => Promise<unknown>) {
  clearReadCache();
  resetSettingsCache();
  await setDefaultCurrency('INR');
  mockStats.calls = 0;
  mockStats.rows = 0;
  mockAsked.length = 0;
  const start = performance.now();
  await load();
  return { ms: performance.now() - start, queries: mockStats.calls, rows: mockStats.rows };
}

describe(`a ${ENTRIES.toLocaleString('en-US')}-entry ledger`, () => {
  jest.setTimeout(120000);
  beforeAll(async () => {
    await seedLedger(mockRaw, ENTRIES);
    trackDataVersion();
    // Statement compilation, once.
    await getMonthlyCashFlow(7, new Date(), false);
  });

  describe('figures equal a recomputation from the raw rows', () => {
    it('shows every entry the period has, newest day first', async () => {
      const rows = await listTransactions({ fromDate: range.start, toDate: range.end });
      const raw = await mockRaw.getAllAsync<{ n: number }>(
        `SELECT COUNT(*) AS n FROM transactions WHERE date >= ? AND date <= ?`,
        [range.start, range.end]
      );
      expect(rows).toHaveLength(raw[0].n);
      const dates = rows.map((r) => r.date);
      expect([...dates].sort().reverse()).toEqual(dates);
    });

    it('adds up the period’s income and spending as the rows do', async () => {
      const cmp = await getRangeComparison(range, previousPeriodRange(CURRENT_PERIOD), 'month');
      const [raw] = await mockRaw.getAllAsync<{ income: number; expense: number }>(
        `SELECT
           COALESCE(SUM(CASE WHEN ${INCOME_ROWS} THEN t.amount_minor ELSE 0 END), 0) AS income,
           COALESCE(SUM(CASE WHEN ${SPEND_ROWS} THEN ${SPEND_AMOUNT} ELSE 0 END), 0) AS expense
         FROM transactions t JOIN accounts a ON a.id = t.account_id
         WHERE t.date >= ? AND t.date <= ? AND a.currency = 'INR'`,
        [range.start, range.end]
      );
      expect(cmp.current.incomeMinor).toBe(raw.income);
      expect(cmp.current.expenseMinor).toBe(raw.expense);
    });

    it.each([7, 12, 30])(
      'shows %i months of cash flow as a sum over the whole ledger gives it',
      async (months) => {
        const reference = new Date();
        for (const hide of [false, true]) {
          const flow = await getMonthlyCashFlow(months, reference, hide);
          const notSensitive = hide
            ? ` AND COALESCE((SELECT c.is_sensitive OR COALESCE((SELECT p.is_sensitive FROM categories p WHERE p.id = c.parent_id), 0) FROM categories c WHERE c.id = t.category_id), 0) = 0`
            : '';
          const todayIso = toLocalIsoDate(new Date());
          // The earlier version: every row of the ledger up to today, grouped by month.
          const all = await mockRaw.getAllAsync<{ ym: string; income: number; expense: number }>(
            `SELECT strftime('%Y-%m', t.date) AS ym,
             SUM(CASE WHEN ${INCOME_ROWS} THEN t.amount_minor ELSE 0 END) AS income,
             SUM(CASE WHEN ${SPEND_ROWS} THEN ${SPEND_AMOUNT} ELSE 0 END) AS expense
           FROM transactions t JOIN accounts a ON a.id = t.account_id
           WHERE (${INCOME_ROWS} OR ${SPEND_ROWS}) AND a.currency = 'INR' AND t.date <= ?${notSensitive}
           GROUP BY ym`,
            [todayIso]
          );
          const byMonth = new Map(all.map((r) => [r.ym, r]));
          const firstMonth = all.map((r) => r.ym).sort()[0];
          expect(flow).toHaveLength(months);
          for (const point of flow) {
            const row = byMonth.get(point.month!);
            expect(point.incomeMinor).toBe(row?.income ?? 0);
            expect(point.expenseMinor).toBe(Math.max(0, row?.expense ?? 0));
            expect(point.recorded).toBe(
              firstMonth != null && point.month! >= firstMonth && point.month! <= todayIso.slice(0, 7)
            );
          }
        }
      }
    );

    it.each([false, true])(
      'uses older money for savings month by month as the rows say (private categories hidden: %p)',
      async (hide) => {
        // Which seeded months save more than they keep depends on today's date, so one is made certain.
        await mockTestDb.runAsync(
          `INSERT INTO transactions (id, type, account_id, to_account_id, amount_minor, date)
           VALUES ('older-money', 'transfer', 'bank1', 'sav1', 10000000000, ?)`,
          [addMonthsToIsoDate(toLocalIsoDate(new Date()), -6)]
        );
        const notPrivate = hide ? ` AND ${PUBLIC_CATEGORY_FAMILY}` : '';
        const months = await mockRaw.getAllAsync<MonthMoney>(
          `SELECT substr(t.date, 1, 7) AS month,
             SUM(CASE WHEN t.type = 'income'${notPrivate} THEN t.amount_minor
                      WHEN t.type = 'expense'${notPrivate} THEN -t.amount_minor ELSE 0 END) AS keptMinor,
             SUM(CASE WHEN t.type = 'transfer' THEN t.amount_minor ELSE 0 END) AS savedMinor
           FROM transactions t GROUP BY month ORDER BY month`
        );
        // The four everyday accounts opened with ₹50,000 each.
        const used = runOlderMoney(months, 4 * 5000000);
        expect(used.size).toBeGreaterThan(0);
        for (const { month } of months) {
          const { usedMinor } = await getOlderMoney({ start: `${month}-01`, end: `${month}-31` }, hide);
          expect([month, usedMinor]).toEqual([month, used.get(month) ?? 0]);
        }
        await mockTestDb.runAsync(`DELETE FROM transactions WHERE id = 'older-money'`);
      }
    );

    it('keeps every account’s balance equal to its opening balance plus what moved through it', async () => {
      const accounts = await listAccounts(true);
      for (const account of accounts.filter((a) => !a.investment && a.currency === 'INR')) {
        const [moved] = await mockRaw.getAllAsync<{ net: number }>(
          `SELECT COALESCE(SUM(CASE
               WHEN t.account_id = ? AND t.type = 'income' THEN t.amount_minor
               WHEN t.account_id = ? THEN -t.amount_minor
               WHEN t.to_account_id = ? THEN t.amount_minor
               ELSE 0 END), 0) AS net
           FROM transactions t WHERE t.account_id = ? OR t.to_account_id = ?`,
          [account.id, account.id, account.id, account.id, account.id]
        );
        expect(account.currentBalanceMinor).toBe(account.openingBalanceMinor + moved.net);
      }
    });

    it('adds up the spending of each quarter of the last year as the rows do', async () => {
      const today = toLocalIsoDate(new Date());
      let from = addDaysToIsoDate(today, -365);
      for (let step = 0; step < 4; step++) {
        const to = addDaysToIsoDate(from, 90);
        const cmp = await getRangeComparison({ start: from, end: to }, { start: from, end: from }, 'month');
        const [r] = await mockRaw.getAllAsync<{ expense: number }>(
          `SELECT COALESCE(SUM(CASE WHEN ${SPEND_ROWS} THEN ${SPEND_AMOUNT} ELSE 0 END), 0) AS expense
           FROM transactions t JOIN accounts a ON a.id = t.account_id
           WHERE t.date >= ? AND t.date <= ? AND a.currency = 'INR'`,
          [from, to]
        );
        expect(r.expense).toBeGreaterThan(0);
        expect(cmp.current.expenseMinor).toBe(r.expense);
        from = addDaysToIsoDate(to, 1);
      }
    });
  });

  describe('reads that let SQLite do the work', () => {
    it('gives every month-end of a net worth trend what asking for it alone gives, in four round-trips', async () => {
      const now = new Date();
      let trend: Awaited<ReturnType<typeof getNetWorthTrend>> = [];
      const { queries } = await loadWithStats(async () => (trend = await getNetWorthTrend(14, now)));
      expect(queries).toBeLessThanOrEqual(4);
      for (const [k, point] of trend.entries()) {
        const back = trend.length - 1 - k;
        const end = back === 0 ? now : new Date(now.getFullYear(), now.getMonth() - back + 1, 0);
        expect((await getNetWorthTrend(1, end))[0].netWorthMinor).toBe(point.netWorthMinor);
      }
    });

    it('finds the same monthly charges as going through every entry, without reading them all', async () => {
      const today = toLocalIsoDate(new Date());
      let found: Awaited<ReturnType<typeof findMonthlyPatterns>> = [];
      const { rows } = await loadWithStats(async () => (found = await findMonthlyPatterns(today)));
      expect(rows).toBeLessThan(200);

      const thisMonth = today.slice(0, 7);
      const monthBefore = (ym: string) => addMonthsToIsoDate(`${ym}-01`, -1).slice(0, 7);
      const entries = await mockRaw.getAllAsync<{ key: string; amount: number; date: string }>(
        `SELECT 'sub-' || t.category_id || ':' || a.currency AS key, t.amount_minor AS amount, t.date
         FROM transactions t JOIN accounts a ON a.id = t.account_id JOIN categories c ON c.id = t.category_id
         WHERE t.type = 'expense' AND t.loan_payment_id IS NULL AND t.loan_id IS NULL AND t.date >= ? AND t.date <= ?
           AND c.archived = 0 AND c.is_system = 0 AND NOT EXISTS (
             SELECT 1 FROM recurring_rules r JOIN accounts ra ON ra.id = r.account_id
             WHERE r.active = 1 AND r.type = 'expense' AND r.category_id = t.category_id AND ra.currency = a.currency)
         ORDER BY t.date DESC, t.created_at DESC`,
        [addMonthsToIsoDate(`${thisMonth}-01`, -6), today]
      );
      const expected = new Map<string, number>();
      for (const key of new Set(entries.map((e) => e.key))) {
        const own = entries.filter((e) => e.key === key);
        const latest = own[0];
        let month = latest.date.slice(0, 7);
        if (month !== thisMonth && month !== monthBefore(thisMonth)) continue;
        const like = own.filter(
          (e) =>
            Math.abs(e.amount - latest.amount) <= latest.amount * 0.1 &&
            Math.abs(Number(e.date.slice(8)) - Number(latest.date.slice(8))) <= 5
        );
        let months = 0;
        for (; like.some((e) => e.date.startsWith(month)); month = monthBefore(month)) months += 1;
        if (months >= 3) expected.set(key, months);
      }
      expect(expected.size).toBeGreaterThan(0);
      expect(new Map(found.map((s) => [s.key, s.months]))).toEqual(expected);
    });

    it('finds recent entries by date, never through an index every entry shares', async () => {
      await loadWithStats(async () => {
        await findMonthlyPatterns();
        await findUnscheduledSubscriptions();
        await getRepeatEntries();
        await listMostUsedExpenseCategories(6, addDaysToIsoDate(toLocalIsoDate(new Date()), -90));
        await purchaseMatches();
      });
      const onEntries = mockAsked.filter(({ sql }) => /FROM transactions/.test(sql));
      expect(onEntries).toHaveLength(5);
      for (const { sql, params } of [...onEntries]) {
        const plan = (
          await mockRaw.getAllAsync<{ detail: string }>(`EXPLAIN QUERY PLAN ${sql}`, params as any[])
        ).map((step) => step.detail);
        // "loan_id IS NULL" and "split_id IS NULL" fit nearly every entry: an index on them reads the whole ledger.
        expect(plan.filter((step) => /idx_transactions_(loan|split|category) /.test(step))).toEqual([]);
        expect(plan.some((step) => /idx_transactions_(date|repeat) \(date[<>]/.test(step))).toBe(true);
      }
    });

    it('reads no entry to say that no income is an old balance', async () => {
      const { rows } = await loadWithStats(async () => expect(await findStartingBalances()).toEqual([]));
      const [categories] = await mockRaw.getAllAsync<{ n: number }>('SELECT COUNT(*) AS n FROM categories');
      expect(rows).toBeLessThanOrEqual(categories.n);
    });

    it('counts a daily goal streak from the last day over it, not from the first expense', async () => {
      const today = toLocalIsoDate(new Date());
      const days = await mockRaw.getAllAsync<{ date: string; total: number }>(
        `SELECT t.date, SUM(t.amount_minor) AS total FROM transactions t JOIN accounts a ON a.id = t.account_id
         WHERE t.type = 'expense' AND a.currency = 'INR' AND t.date <= ? GROUP BY t.date`,
        [today]
      );
      // A goal broken often, one broken now and then, and one never broken.
      const totals = days.map((d) => d.total).sort((a, b) => a - b);
      for (const goal of [0.5, 0.995, 1].map((share) => totals[Math.floor(share * (totals.length - 1))])) {
        const over = new Set(days.filter((d) => d.total > goal).map((d) => d.date));
        let expected = 0;
        for (let day = today; day >= days[0].date && !over.has(day); day = addDaysToIsoDate(day, -1))
          expected += 1;
        const { rows } = await loadWithStats(async () => {
          const [point] = await getDailyGoalStreakSeries(goal, 1, today);
          expect(point.streakDays).toBe(expected);
        });
        expect(rows).toBeLessThanOrEqual(1);
      }
    });
  });

  describe('each screen’s load stays within its round-trips and a generous time', () => {
    // Round-trips are exact and the same on every machine: a new one per row or per month shows here at once.
    // Times are ten or more times what a laptop takes, so a slow CI runner does not trip them; a lost index would.
    const loads: [string, () => Promise<unknown>, number, number][] = [
      [
        'Home',
        () =>
          Promise.all([
            listTransactions({ fromDate: range.start, toDate: range.end, limit: 6 }),
            getRangeComparison(range, previousPeriodRange(CURRENT_PERIOD), 'month'),
            getCarryInMinor(range.start, false),
            getOlderMoney(range, false),
            getSetAside(undefined, false),
            listAccounts(),
            listCategories(),
            listLoans(),
            listRecurringRules(),
            getLoanProgress(),
            listCardCycles(),
            listBudgetsForMonth(undefined, false),
            listSavingsGoals(),
            getTodaySpend(undefined, false),
            getMonthPaceInputs(),
            getStillToPayThisMonth(),
            loadNeedsYou(),
          ]),
        60,
        2000,
      ],
      [
        'Activity (a month)',
        () =>
          Promise.all([
            listTransactions({ fromDate: range.start, toDate: range.end }),
            listAccounts(),
            listCategories(),
            getRangeComparison(range, previousPeriodRange(CURRENT_PERIOD), 'month'),
          ]),
        18,
        1500,
      ],
      [
        'Reports (a month)',
        () =>
          Promise.all([
            getRangeComparison(range, previousPeriodRange(CURRENT_PERIOD), 'month'),
            getNetWorthTrend(7, new Date()),
            getMonthlyCashFlow(7, new Date(), false),
            getCategoryMonthlyTotals(7, new Date(), false),
            getDailyExpenseTotals(range, false),
            listCategories(),
            getTidyUpReport(),
            listAccounts(),
          ]),
        30,
        2000,
      ],
      [
        'a cold start (Home, Needs you, then Activity and You)',
        async () => {
          await Promise.all([
            listTransactions({ fromDate: range.start, toDate: range.end, limit: 5 }),
            getPeriodSummary(range),
            getCarryInMinor(range.start, false),
            getOlderMoney(range, false),
            getSetAside(undefined, false),
            listAccounts(true),
            listCategories(true),
            getStillToPayThisMonth(),
          ]);
          await Promise.all([
            listLoans(),
            getLoanProgress(),
            listRecurringRules(),
            listCardCycles(),
            getStillToPayParts(),
            getMonthPaceInputs(),
          ]);
          await loadNeedsYou();
          await Promise.all([
            listTransactions({ fromDate: range.start, toDate: range.end }),
            listAccounts(true),
            listCategories(true),
            getRangeComparison(range, previousPeriodRange(CURRENT_PERIOD), 'month'),
          ]);
          await Promise.all([listAccounts(true), countTransactions(), listLoans(), listPeople()]);
        },
        // Accounts, categories, loans, rules and this month's summary are each read once between them all. What is
        // set aside (goals, SIPs still to come) is two reads of its own, and entries dated later, for low balances, one.
        44,
        2000,
      ],
      [
        'Plan',
        () => Promise.all([listLoans(), getLoanProgress(), listPeople(), listSavingsGoals(), listAccounts()]),
        8,
        1500,
      ],
    ];

    it.each(loads)('%s', async (_name, load, maxQueries, maxMs) => {
      await load(); // warm
      const { ms, queries } = await loadWithStats(load);
      expect(queries).toBeLessThanOrEqual(maxQueries);
      expect(ms).toBeLessThan(maxMs);
    });
  });
});
