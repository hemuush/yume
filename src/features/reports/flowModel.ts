import type { PeriodComparison } from '@/db/reports';
import { allocateRoundedMinor, roundedMinor } from '@/lib/round';

type Summary = Pick<
  PeriodComparison['current'],
  'incomeMinor' | 'expenseMinor' | 'categoryBreakdown' | 'excessRefundMinor'
>;
type Branch = {
  key: string;
  name: string;
  amount: number;
  prior: number;
  id?: string;
  color?: string;
};

/** How much of a shortfall period's spending its income covered: never "100%" while there is a shortfall. */
export const coveredPct = (income: number, spent: number) => Math.min(99, Math.round((100 * income) / spent));

// Kept includes transfers to savings. netMinor already subtracts those transfers.
export function moneyFlow(current: Summary, previous: Summary) {
  const income = roundedMinor(current.incomeMinor);
  const spent = roundedMinor(current.expenseMinor);
  const kept = Math.max(0, income - spent);
  const gap = Math.max(0, spent - income);
  const rows = current.categoryBreakdown
    .filter((c) => c.totalMinor > 0)
    .sort((a, b) => b.totalMinor - a.totalMinor);
  const amounts = allocateRoundedMinor(rows.map((r) => r.totalMinor));
  const old = allocateRoundedMinor(previous.categoryBreakdown.map((r) => r.totalMinor));
  const byId = new Map(previous.categoryBreakdown.map((r, i) => [r.categoryId, old[i]]));
  const branches: Branch[] = [];
  if (kept > 0)
    branches.push({
      key: 'kept',
      name: 'Kept',
      amount: kept,
      prior: Math.max(0, roundedMinor(previous.incomeMinor) - roundedMinor(previous.expenseMinor)),
    });
  const limit = 6 - branches.length;
  const visible = rows.length > limit ? limit - 1 : rows.length;
  let gross = 0;
  for (const [i, c] of rows.entries()) {
    const amount = amounts[i];
    gross += amount;
    if (i < visible && amount > 0)
      branches.push({
        key: 'cat:' + c.categoryId,
        id: c.categoryId,
        name: c.name,
        color: c.color,
        amount,
        prior: byId.get(c.categoryId) ?? 0,
      });
  }
  if (rows.length > visible) {
    const amount = amounts.slice(visible).reduce((a, b) => a + b, 0);
    if (amount)
      branches.push({
        key: 'rest',
        name: 'More categories',
        amount,
        prior: rows.slice(visible).reduce((n, c) => n + (byId.get(c.categoryId) ?? 0), 0),
      });
  }
  if (spent > gross)
    branches.push({ key: 'unassigned', name: 'Uncategorised', amount: spent - gross, prior: 0 });
  const refunds = Math.max(0, gross - spent);
  const total = income + gap + refunds;
  const delta = spent - roundedMinor(previous.expenseMinor);
  const driver = branches
    .filter((b) => b.id && (b.amount - b.prior) * delta > 0)
    .sort((a, b) => Math.abs(b.amount - b.prior) - Math.abs(a.amount - a.prior))[0];
  return {
    income,
    spent,
    kept,
    gap,
    refunds,
    total,
    branches,
    delta,
    driver,
    excess: roundedMinor(current.excessRefundMinor ?? 0),
  };
}

// A single branch can be wider than a row. Stack the ends in proportion to their
// widths, with enough room for each two-line touch target.
export function ribbons(branches: Branch[], total: number, row: number) {
  const trunk = Math.min(162, branches.length * row * 0.7);
  const widths = branches.map((b) => (trunk * b.amount) / total);
  const height = widths.reduce((sum, w) => sum + Math.max(row, w + 4), 0);
  let from = (height - trunk) / 2,
    to = 0;
  const bands = widths.map((w) => {
    const h = Math.max(row, w + 4);
    const end = to + (h - w) / 2;
    const path = `M5 ${from} C86 ${from} 114 ${end} 195 ${end} v${w} C114 ${end + w} 86 ${from + w} 5 ${from + w} Z`;
    const band = { path, end, w, h };
    from += w;
    to += h;
    return band;
  });
  return { height, trunk, bands };
}
