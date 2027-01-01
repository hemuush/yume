import { savingsRateLabel } from '@/lib/savingsRate';
import { formatPctChange } from '@/lib/format';

/**
 * Suu's one line on the home screen, from real figures: spending over income first, then a rise on last month, then how
 * much of the income is unspent. With `hideSavings` it never names a saved share, which beside the free figure would
 * give the hidden savings away.
 */
export function suuLine(
  /** Share of the income unspent; null when nothing has come in this month. */
  savingsPct: number | null,
  /** Null with no earlier period to compare against. */
  expenseChangePct: number | null,
  topCategoryName: string | null = null,
  hideSavings = false,
  /** Some of the income is hidden, so nothing said here may lean on how much came in. */
  incomeHidden = false
): string {
  if (expenseChangePct == null) return 'Log a few days and I’ll spot trends.';
  if (incomeHidden) savingsPct = null;
  if (savingsPct != null && savingsPct < 0) return 'Spending passed income this month.';
  if (expenseChangePct > 0) {
    const rise = `Spending up ${formatPctChange(expenseChangePct)}`;
    return topCategoryName ? `${rise}, mostly ${topCategoryName}.` : `${rise}.`;
  }
  if (incomeHidden) {
    return expenseChangePct < 0
      ? `Spending down ${formatPctChange(-expenseChangePct)} on last month.`
      : 'Spending is level with last month.';
  }
  if (savingsPct == null) return 'No income logged this month yet.';
  if (savingsPct < 20) return 'Spending is within income.';
  return hideSavings
    ? 'Spending is below income.'
    : `${savingsRateLabel(100 - Math.round(100 - savingsPct))} of income unspent.`;
}
