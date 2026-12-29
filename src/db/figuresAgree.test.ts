/**
 * The same figure on every screen: one random ledger (refunds, subcategories, private families, a second currency, an
 * archived account, transfers and savings, corrections, valuations), and every month's totals worked out by hand and by
 * each read that shows them: Home, Reports, the category page, budgets, labels, Activity, the export picker, PDF, Excel.
 */
import type * as XLSXTypes from 'xlsx-js-style';
import { createRealDataTestDb, type AsyncDb } from '@/test-support/realDataTestDb';

jest.setTimeout(60000);

let mockDb: AsyncDb;
jest.mock('@/db/client', () => ({ getDb: async () => mockDb }));
jest.mock('@/lib/notifications', () => ({ rebuildNotifications: async () => true }));

import { CREATE_TABLES_SQL } from '@/db/schema';
import { listAccounts, listCategories, listTransactions } from '@/db/ledger';
import { listBudgetsForMonth } from '@/db/budgets';
import { expenseLabelTotals } from '@/db/expenseLabels';
import { listEntryMonths, readExportComparison, readRangePreview } from '@/db/exportSummary';
import {
  getAccountBreakdown,
  getCategoryMonthlyTotals,
  getCategoryOverview,
  getDailyExpenseTotals,
  getMonthlyCashFlow,
  getNetWorthTrend,
  getPeriodSummary,
  getSpendByMonth,
  trackedBalanceParts,
} from '@/db/reports';
import { clearReadCache } from '@/db/readCache';
import { resetSettingsCache, setDefaultCurrency } from '@/db/settings';
import { addMonthsToIsoDate, toLocalIsoDate } from '@/lib/date';
import { buildExportWorkbook } from '@/lib/exportExcel';
import { privateSummary } from '@/lib/privateSummary';
import { loadReportInput } from '@/lib/report/loadReportInput';
import { computeReport } from '@/lib/report/reportData';
import { netActivitySpend, chartTransactionsFor } from '@/features/transactions/transactions.helpers';

function random(seed: number) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (min: number, max: number) => min + Math.floor(next() * (max - min + 1));
  return { next, int, pick: <T>(items: readonly T[]) => items[int(0, items.length - 1)] };
}

const TODAY = toLocalIsoDate(new Date());
const MONTHS = [3, 2, 1, 0].map((n) => addMonthsToIsoDate(`${TODAY.slice(0, 7)}-01`, -n).slice(0, 7));

const ACCOUNTS = [
  ['bank', 'bank', 'INR', 500_000, 0, 0],
  ['cash', 'cash', 'INR', 20_000, 0, 0],
  ['card', 'credit_card', 'INR', -30_000, 0, 0],
  ['old', 'bank', 'INR', 7_000, 1, 0],
  ['usd', 'bank', 'USD', 9_000, 0, 0],
  ['pot', 'savings', 'INR', 40_000, 0, 0],
  ['fund', 'savings', 'INR', 60_000, 0, 1],
] as const;
/** id, kind, parent, private */
const CATEGORIES = [
  ['food', 'expense', null, 0],
  ['eatout', 'expense', 'food', 0],
  ['home', 'expense', null, 0],
  ['rent', 'expense', 'home', 1],
  ['fix', 'expense', 'home', 0],
  ['sip', 'expense', null, 1],
  ['pay', 'income', null, 0],
  ['interest', 'income', null, 1],
] as const;
/** A family with any private member stays out as a whole. */
const PRIVATE = new Set(['home', 'rent', 'fix', 'sip', 'interest']);
const TOP: Record<string, string> = { eatout: 'food', rent: 'home', fix: 'home' };

interface Row {
  id: string;
  type: 'income' | 'expense' | 'transfer';
  account: string;
  to: string | null;
  category: string | null;
  amount: number;
  date: string;
  note: string;
  refund: boolean;
}

async function seed(n: number): Promise<Row[]> {
  const r = random(n);
  mockDb = createRealDataTestDb();
  await mockDb.execAsync(CREATE_TABLES_SQL);
  resetSettingsCache();
  clearReadCache();
  await setDefaultCurrency('INR');
  for (const [id, type, currency, opening, archived, tracked] of ACCOUNTS)
    await mockDb.runAsync(
      'INSERT INTO accounts (id, name, type, currency, opening_balance_minor, archived, tracked) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [id, id, type, currency, opening, archived, tracked]
    );
  for (const [id, kind, parent, isPrivate] of CATEGORIES)
    await mockDb.runAsync(
      'INSERT INTO categories (id, name, kind, parent_id, is_sensitive) VALUES (?, ?, ?, ?, ?)',
      [id, id, kind, parent, isPrivate]
    );
  const day = () => {
    const month = r.pick(MONTHS);
    const last = month === TODAY.slice(0, 7) ? Number(TODAY.slice(8)) : 28;
    return `${month}-${String(r.int(1, last)).padStart(2, '0')}`;
  };
  const spendable = ['bank', 'cash', 'card', 'old', 'usd'];
  const expenseIds = CATEGORIES.filter((c) => c[1] === 'expense').map((c) => c[0]);
  const rows: Row[] = [];
  for (let i = 0; i < 160; i++) {
    const roll = r.next();
    const base = { id: `t${i}`, date: day(), amount: r.int(1, 90_000), to: null, refund: false };
    const note = r.pick(['', 'Tea', ' Tea ', 'Auto', 'Shop']);
    if (roll < 0.55)
      rows.push({
        ...base,
        type: 'expense',
        account: r.pick(spendable),
        category: r.pick(expenseIds),
        note,
      });
    else if (roll < 0.68)
      rows.push({
        ...base,
        type: 'income',
        account: r.pick(spendable),
        category: r.pick(expenseIds),
        note,
        refund: true,
      });
    else if (roll < 0.8)
      rows.push({
        ...base,
        type: 'income',
        account: r.pick(spendable),
        category: r.pick(['pay', 'interest']),
        note,
      });
    else {
      const ends = ['bank', 'cash', 'card', 'old', 'pot', 'fund'];
      const account = r.pick(ends);
      rows.push({
        ...base,
        type: 'transfer',
        account,
        to: r.pick(ends.filter((e) => e !== account)),
        category: null,
        note,
      });
    }
  }
  for (const t of rows)
    await mockDb.runAsync(
      `INSERT INTO transactions (id, type, account_id, to_account_id, category_id, amount_minor, date, note, is_refund)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [t.id, t.type, t.account, t.to, t.category, t.amount, t.date, t.note, t.refund ? 1 : 0]
    );
  await mockDb.runAsync(
    "INSERT INTO balance_corrections (id, account_id, date, amount_minor) VALUES ('c1', 'bank', ?, -4321), ('c2', 'old', ?, 555)",
    [`${MONTHS[1]}-10`, `${MONTHS[2]}-10`]
  );
  await mockDb.runAsync(
    "INSERT INTO account_valuations (id, account_id, date, value_minor) VALUES ('v1', 'fund', ?, 150000)",
    [`${MONTHS[2]}-15`]
  );
  for (const [i, month] of MONTHS.entries())
    for (const category of ['food', 'eatout', 'home', 'sip'])
      await mockDb.runAsync(
        'INSERT INTO budgets (id, category_id, period_month, limit_amount_minor, rollover) VALUES (?, ?, ?, ?, ?)',
        [`${month}-${category}`, category, month, 200_000 + i, 0]
      );
  return rows;
}

const inr = (t: Row) => t.account !== 'usd';
const spend = (t: Row) => (t.type === 'expense' ? t.amount : t.refund ? -t.amount : 0);
const income = (t: Row) => (t.type === 'income' && !t.refund ? t.amount : 0);
const total = (rows: Row[], of: (t: Row) => number) => rows.reduce((sum, t) => sum + of(t), 0);
const floor = (n: number) => Math.max(0, n);
const endOf = (month: string) => {
  const [y, m] = month.split('-').map(Number);
  return `${month}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`;
};
const by = (rows: Row[], key: (t: Row) => string | null, of: (t: Row) => number) => {
  const out: Record<string, number> = {};
  for (const t of rows) {
    const k = key(t);
    if (k != null) out[k] = (out[k] ?? 0) + of(t);
  }
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v > 0));
};
const top = (t: Row) => (t.category ? (TOP[t.category] ?? t.category) : null);
const spending = (t: Row) => t.type === 'expense' || t.refund;
const earning = (t: Row) => t.type === 'income' && !t.refund;

describe.each([1, 2, 3, 4, 5, 6])('ledger %i', (n) => {
  let rows: Row[];
  beforeEach(async () => {
    rows = await seed(n);
  });

  it.each([false, true])('gives each month the same totals everywhere (amounts hidden: %s)', async (hide) => {
    const seen = rows.filter((t) => inr(t) && !(hide && t.category && PRIVATE.has(t.category)));
    const flow = await getMonthlyCashFlow(4, undefined, hide);
    const tracks = await getCategoryMonthlyTotals(4, undefined, hide);
    const picker = await getSpendByMonth(hide);
    const exportMonths = await listEntryMonths('INR', hide);
    const categories = await listCategories(true);
    const accounts = await listAccounts(true);
    for (const [i, month] of MONTHS.entries()) {
      const range = { start: `${month}-01`, end: endOf(month) };
      const mine = seen.filter((t) => t.date.startsWith(month));
      const spent = floor(total(mine, spend));
      const earned = total(mine, income);
      const byTop = by(mine.filter(spending), top, spend);

      const summary = privateSummary(await getPeriodSummary(range), hide);
      expect([month, summary.expenseMinor, summary.incomeMinor]).toEqual([month, spent, earned]);
      expect(Object.fromEntries(summary.categoryBreakdown.map((c) => [c.categoryId, c.totalMinor]))).toEqual(
        byTop
      );
      expect(Object.fromEntries(summary.incomeBreakdown.map((c) => [c.categoryId, c.totalMinor]))).toEqual(
        by(mine.filter(earning), top, income)
      );
      expect([flow[i].month, flow[i].expenseMinor, flow[i].incomeMinor]).toEqual([month, spent, earned]);
      expect(
        Object.fromEntries(
          tracks.filter((t) => t.totalsMinor[i] > 0).map((t) => [t.categoryId, t.totalsMinor[i]])
        )
      ).toEqual(byTop);
      expect(picker.byMonth.get(month) ?? 0).toBe(spent);
      expect(floor(exportMonths.find((m) => m.month === month)?.spentMinor ?? 0)).toBe(spent);
      expect(await readRangePreview('INR', { from: range.start, to: range.end }, hide)).toEqual({
        count: rows.filter((t) => t.date.startsWith(month)).length,
        spentMinor: spent,
      });
      const days = await getDailyExpenseTotals(range, hide, 'signed');
      expect(floor(days.reduce((sum, d) => sum + d.totalMinor, 0))).toBe(spent);
      const labels = await expenseLabelTotals(range.start, range.end, hide);
      expect(floor(labels.reduce((sum, l) => sum + l.totalMinor, 0))).toBe(spent);
      for (const kind of ['expense', 'income'] as const)
        expect(
          Object.fromEntries(
            (await getAccountBreakdown(range, kind, hide)).map((a) => [a.accountId, a.totalMinor])
          )
        ).toEqual(
          by(
            mine.filter(kind === 'expense' ? spending : earning),
            (t) => t.account,
            kind === 'expense' ? spend : income
          )
        );
      const listed = await listTransactions({ fromDate: range.start, toDate: range.end, limit: 1000 });
      expect(
        netActivitySpend(
          chartTransactionsFor(
            listed,
            new Map(accounts.map((a) => [a.id, a])),
            new Map(categories.map((c) => [c.id, c])),
            'INR',
            hide
          )
        )
      ).toBe(spent);
      for (const budget of await listBudgetsForMonth(month, hide)) {
        const id = budget.budget.categoryId;
        const own = mine.filter((t) => t.category === id || top(t) === id);
        expect([month, id, budget.spentMinor]).toEqual([month, id, floor(total(own, spend))]);
      }
      if (hide) continue;
      for (const id of ['food', 'home', 'sip']) {
        const page = await getCategoryOverview(id, 'expense', range, 4);
        expect(page.totalMinor).toBe(byTop[id] ?? 0);
        expect(page.months[3].totalMinor).toBe(byTop[id] ?? 0);
        expect(page.spentMinor - page.refundMinor).toBe(
          total(
            mine.filter((t) => top(t) === id),
            spend
          )
        );
      }
    }
  });

  it('puts the same totals in the PDF and the workbook', async () => {
    for (const month of MONTHS) {
      const [year, m] = month.split('-').map(Number);
      const period = { kind: 'month' as const, year, month: m };
      const data = await loadReportInput(period);
      const report = computeReport({ ...data, period, today: TODAY });
      const mine = rows.filter((t) => inr(t) && t.date.startsWith(month));
      const spent = floor(total(mine, spend));
      const earned = total(mine, income);
      const byTop = by(mine.filter(spending), top, spend);
      expect([report.spentMinor, report.incomeMinor]).toEqual([spent, earned]);
      expect(Object.fromEntries(report.spendByCategory.map((c) => [c.id, c.totalMinor]))).toEqual(byTop);
      const before = await readExportComparison('INR', { from: `${month}-01`, to: endOf(month) });
      expect(before).toEqual({ spentMinor: spent, incomeMinor: earned });

      const book: XLSXTypes.WorkBook = buildExportWorkbook(data, period);
      const cell = (sheet: string, ref: string) => book.Sheets[sheet][ref]?.v as number;
      expect([cell('Summary', 'A5'), cell('Summary', 'C5')]).toEqual([earned / 100, spent / 100]);
      const sheet = book.Sheets.Categories;
      const fromSheet: Record<string, number> = {};
      for (let row = 2; sheet[`B${row}`]; row++)
        if (sheet[`C${row}`].v === 'expense')
          fromSheet[sheet[`B${row}`].v] = Math.round(sheet[`D${row}`].v * 100);
      expect(fromSheet).toEqual(byTop);
    }
  });

  it('ends the net worth line on the balance You shows', async () => {
    const accounts = await listAccounts();
    const parts = trackedBalanceParts({ accounts, loans: [], people: [], defaultCurrency: 'INR' });
    const trend = await getNetWorthTrend(4);
    expect(trend[3].netWorthMinor).toBe(parts.accountsMinor);
  });
});
