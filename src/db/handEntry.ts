/**
 * Whether the next run of schedule `r` (the caller's recurring_rules alias) looks typed in by hand already: the same
 * kind, accounts and category, within a tenth of the amount, on its day (a few days either side for a monthly or yearly
 * one). Yume then leaves that run for the person to record or skip, so it is never counted twice or dropped unasked.
 */
export const handEnteredSql = (r: string) => `EXISTS (SELECT 1 FROM transactions h
   WHERE h.rule_id IS NULL AND h.loan_payment_id IS NULL AND h.type = ${r}.type AND h.account_id = ${r}.account_id
     AND h.to_account_id IS ${r}.to_account_id AND h.category_id IS ${r}.category_id
     AND ABS(h.amount_minor - COALESCE(${r}.next_amount_minor, ${r}.amount_minor)) * 10
       <= COALESCE(${r}.next_amount_minor, ${r}.amount_minor)
     AND h.date BETWEEN
       date(${r}.next_run_date, CASE WHEN ${r}.frequency IN ('monthly', 'yearly') THEN '-3 days' ELSE '+0 days' END)
       AND date(${r}.next_run_date, CASE WHEN ${r}.frequency IN ('monthly', 'yearly') THEN '+3 days' ELSE '+0 days' END))`;
