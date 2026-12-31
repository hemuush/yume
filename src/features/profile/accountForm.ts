import { parseCycleDays, parseMinDue } from '@/lib/cardCycle';
import { earnsKnownRate, parseYearlyRate } from '@/lib/investment';
import type { AccountType, InvestmentKind } from '@/types';

/** What both account sheets (new and edit) hold, as typed. */
interface AccountForm {
  name: string;
  type: AccountType;
  tracked: boolean;
  kind: InvestmentKind | null;
  /** Worked out by the sheet: an untouched field keeps its exact stored amount. NaN when it does not read. */
  openingBalanceMinor: number;
  /** The same for a card's limit; null for none. */
  creditLimitMinor: number | null;
  statementDay: string;
  dueDay: string;
  minDuePct: string;
  minDueFloor: string;
  rate: string;
  maturity: string;
}

/** Checks the form and turns it into what the account is saved with, or says the first thing that is wrong. */
export function readAccountForm(form: AccountForm) {
  const name = form.name.trim();
  if (!name) return { error: 'Enter a name' };
  const card = form.type === 'credit_card';
  const { openingBalanceMinor } = form;
  const creditLimitMinor = card ? form.creditLimitMinor : null;
  if (
    !Number.isFinite(openingBalanceMinor) ||
    (creditLimitMinor !== null && !Number.isFinite(creditLimitMinor))
  )
    return {
      error: `Enter a valid opening balance${card ? ' and credit limit' : ''}`,
      // The words name both amounts; the mark goes on the one that does not read.
      field: Number.isFinite(openingBalanceMinor) ? ('limit' as const) : ('opening' as const),
    };
  const days = card ? parseCycleDays(form.statementDay, form.dueDay) : { statementDay: null, dueDay: null };
  if ('error' in days) return { error: days.error };
  const minDue = card
    ? parseMinDue(form.minDuePct, form.minDueFloor)
    : { minDueBp: null, minDueFloorMinor: null };
  if ('error' in minDue) return { error: minDue.error };
  const knownRate = form.tracked && earnsKnownRate(form.kind);
  const rate = knownRate ? parseYearlyRate(form.rate) : { rateBp: null };
  if ('error' in rate) return { error: rate.error };
  return {
    values: {
      name,
      type: form.type,
      openingBalanceMinor,
      creditLimitMinor,
      statementDay: days.statementDay,
      dueDay: days.dueDay,
      minDueBp: minDue.minDueBp,
      minDueFloorMinor: minDue.minDueFloorMinor,
      rateBp: rate.rateBp,
      maturityDate: knownRate && form.kind === 'fixed_deposit' && form.maturity ? form.maturity : null,
      tracked: form.tracked,
      investmentKind: form.tracked ? form.kind : null,
    },
  };
}

export type AccountField = 'name' | 'opening' | 'limit' | 'statement' | 'minDue' | 'minDueFloor' | 'rate';

/** Which field one of the checks above is about. */
export function accountField(message: string): AccountField | null {
  if (message === 'Enter a name') return 'name';
  if (message.startsWith('Enter a valid opening balance')) return 'opening';
  if (/statement day|days of the month/.test(message)) return 'statement';
  if (message.startsWith('Minimum due is')) return 'minDue';
  if (message.startsWith('Enter the least')) return 'minDueFloor';
  if (message.startsWith('The yearly rate')) return 'rate';
  return null;
}
