/**
 * The family sheet: one page someone could use without you. What you have, what you owe, who owes you and a note
 * of your own. No account or card numbers are added: a line holds only the name you gave it, what it is and,
 * unless you switch them off, its amount.
 */
import { toLocalIsoDate } from '@/lib/date';
import { accountTypeLabel } from './account';
import { dayMonthYear } from './dateLabels';
import { formatMoney } from './money';
import { roundedMinor } from './round';
import type { FamilySheetPrefs } from './familySheetPrefs';
import type { Account, Loan } from '@/types';

export * from './familySheetPrefs';

export interface FamilyLine {
  key: string;
  name: string;
  /** What it is, never holding an amount. */
  detail: string;
  /** A loan's monthly instalment, shown with the detail only while amounts are. */
  emiMinor?: number;
  nextDueDate?: string | null;
  /** That date has passed unpaid. */
  overdue?: boolean;
  amountMinor: number;
  currency: string;
  /** A savings or investment amount: hidden on screen while Hide amounts is on, as everywhere else. */
  isPrivate: boolean;
}

export interface FamilyData {
  have: FamilyLine[];
  owe: FamilyLine[];
  owed: FamilyLine[];
}

interface FamilyInput {
  accounts: Account[];
  loans: Loan[];
  people: { id: string; name: string; balanceMinor: number }[];
  /** Loans and Friends & family hold amounts in this currency. */
  currency: string;
}

const capitalised = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function accountDetail(account: Account): string {
  const kind = capitalised(accountTypeLabel(account));
  const maturity = account.investment?.maturityDate;
  return maturity ? `${kind} · matures ${dayMonthYear(maturity)}` : kind;
}

export function buildFamilyData(
  { accounts, loans, people, currency }: FamilyInput,
  today: string = toLocalIsoDate(new Date())
): FamilyData {
  const data: FamilyData = { have: [], owe: [], owed: [] };
  for (const account of accounts) {
    if (account.archived) continue;
    const isCard = account.type === 'credit_card';
    const line: FamilyLine = {
      key: `account:${account.id}`,
      name: account.name,
      detail: accountDetail(account),
      // A card's balance is below zero while money is owed on it; a card paid ahead owes nothing.
      amountMinor: isCard ? Math.max(0, -account.currentBalanceMinor) : account.currentBalanceMinor,
      currency: account.currency,
      isPrivate: account.type === 'savings',
    };
    (isCard ? data.owe : data.have).push(line);
  }
  for (const loan of loans) {
    // A loan that has not started is not owed yet, as on You and in Reports.
    if (loan.status === 'closed' || loan.startDate > today) continue;
    const lent = loan.direction === 'lent';
    (lent ? data.owed : data.owe).push({
      key: `loan:${loan.id}`,
      name: loan.counterparty,
      detail: lent ? 'Loan you gave' : 'Loan',
      emiMinor: loan.emiAmountMinor,
      nextDueDate: loan.nextDueDate,
      overdue: !!loan.nextDueDate && loan.nextDueDate < today,
      amountMinor: roundedMinor(loan.outstandingPrincipalMinor),
      currency,
      isPrivate: false,
    });
  }
  for (const person of people) {
    if (person.balanceMinor === 0) continue;
    (person.balanceMinor > 0 ? data.owed : data.owe).push({
      key: `person:${person.id}`,
      name: person.name,
      detail: 'Friends & family',
      amountMinor: Math.abs(person.balanceMinor),
      currency,
      isPrivate: false,
    });
  }
  return data;
}

export interface FamilySection {
  key: keyof FamilyData;
  title: string;
  lines: FamilyLine[];
}

const TITLES: Record<keyof FamilyData, string> = {
  have: 'What we have',
  owe: 'What we owe',
  owed: 'Owed to us',
};

/** The sections switched on that have something in them. */
export function familySections(data: FamilyData, prefs: FamilySheetPrefs): FamilySection[] {
  return (['have', 'owe', 'owed'] as const)
    .filter((key) => prefs[key] && data[key].length > 0)
    .map((key) => ({ key, title: TITLES[key], lines: data[key] }));
}

export function familyDetail(line: FamilyLine, amounts: boolean): string {
  const parts = [line.detail];
  if (amounts && line.emiMinor) parts.push(`EMI ${formatMoney(line.emiMinor, line.currency)}`);
  if (line.nextDueDate)
    parts.push(`${line.overdue ? 'overdue since' : 'next'} ${dayMonthYear(line.nextDueDate)}`);
  return parts.join(' · ');
}
