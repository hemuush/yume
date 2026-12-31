import { listAccounts } from '@/db/ledger';
import { listLoans, listPendingLoanPayments } from '@/db/loans';
import { listLaterEntries } from '@/db/laterEntries';
import { listRecurringRules } from '@/db/recurring';
import { getDefaultCurrency } from '@/db/settings';
import { addDaysToIsoDate } from '@/lib/date';
import { PLAN_DAYS } from './planOverview';
import { accountShortfalls, type FundingInputs } from './accountShortfalls';

export async function loadShortfalls(today: string, cached?: FundingInputs) {
  const [accounts, rules, loans, currency, payments, later] = await Promise.all([
    cached?.accounts ?? listAccounts(),
    cached?.rules ?? listRecurringRules(),
    cached?.loans ?? listLoans(),
    cached?.currency ?? getDefaultCurrency(),
    listPendingLoanPayments(addDaysToIsoDate(today, PLAN_DAYS - 1)),
    listLaterEntries(today),
  ]);
  return accountShortfalls({ accounts, rules, loans, currency, later }, payments, today);
}
