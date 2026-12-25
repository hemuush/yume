import { createTransaction, listAccounts, listCategories } from '@/db/ledger';
import { createRecurringRule } from '@/db/recurring';
import { addMonthsToIsoDate, toLocalIsoDate } from '@/lib/date';

/** What onboarding's "Your month" step asks: take-home pay and rent, each with its day of the month. */
export interface StarterMonth {
  payMinor: number;
  payDay: number;
  rentMinor: number;
  rentDay: number;
}

/** The parts of the step already saved, so a retry after a failure saves only what is left. */
export type StarterMonthDone = Set<'paid' | 'payRule' | 'rentRule'>;

/** This month's date on `day`; a 31st lands on a shorter month's last day. */
export function dayThisMonth(today: string, day: number): string {
  return addMonthsToIsoDate(`${today.slice(0, 7)}-01`, 0, day);
}

/** "1st", "2nd", "11th", "22nd", "31st": a day of the month as it is said. */
export function ordinalDay(day: number): string {
  const teen = day % 100 >= 11 && day % 100 <= 13;
  const suffix = teen ? 'th' : (({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[day % 10] ?? 'th');
  return `${day}${suffix}`;
}

/**
 * Saves the step so Home's "Left after bills" is real on day one. Pay goes into the bank account: this month's pay
 * is recorded when its day has passed (the user just said it is paid then), and the next one is a monthly entry
 * that asks before it is saved. Rent is a monthly entry that asks too, from its next due day. A zero amount is
 * skipped; with no account to use, nothing is saved. Each part saved is noted in `done`: pass the same set to a retry.
 */
export async function saveStarterMonth(
  input: StarterMonth,
  today = toLocalIsoDate(new Date()),
  done: StarterMonthDone = new Set()
): Promise<void> {
  const accounts = await listAccounts();
  const account = accounts.find((a) => a.type === 'bank') ?? accounts.find((a) => a.type !== 'credit_card');
  if (!account) return;
  const categories = await listCategories();
  const top = (name: string, kind: 'income' | 'expense') =>
    categories.find((c) => c.name === name && c.kind === kind && !c.parentId)?.id;

  const salary = top('Salary', 'income');
  if (input.payMinor > 0 && salary) {
    const payDate = dayThisMonth(today, input.payDay);
    // Pay a failed try already recorded is this month's, even if the day was changed before the retry.
    const paid = done.has('paid') || payDate <= today;
    if (paid && !done.has('paid')) {
      await createTransaction({
        type: 'income',
        accountId: account.id,
        categoryId: salary,
        amountMinor: input.payMinor,
        date: payDate,
        note: 'Pay',
      });
      done.add('paid');
    }
    if (!done.has('payRule')) {
      await createRecurringRule({
        postingMode: 'confirm',
        type: 'income',
        accountId: account.id,
        categoryId: salary,
        amountMinor: input.payMinor,
        note: 'Pay',
        frequency: 'monthly',
        intervalCount: 1,
        nextRunDate: paid ? addMonthsToIsoDate(payDate, 1, input.payDay) : payDate,
        anchorDay: input.payDay,
      });
      done.add('payRule');
    }
  }

  const rent = top('Rent', 'expense');
  if (input.rentMinor > 0 && rent && !done.has('rentRule')) {
    const rentDate = dayThisMonth(today, input.rentDay);
    await createRecurringRule({
      postingMode: 'confirm',
      type: 'expense',
      accountId: account.id,
      categoryId: rent,
      amountMinor: input.rentMinor,
      note: 'Rent',
      frequency: 'monthly',
      intervalCount: 1,
      nextRunDate: rentDate >= today ? rentDate : addMonthsToIsoDate(rentDate, 1, input.rentDay),
      anchorDay: input.rentDay,
    });
    done.add('rentRule');
  }
}
