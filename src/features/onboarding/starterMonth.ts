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

/** This month's date on `day`; a 31st lands on a shorter month's last day. */
export function dayThisMonth(today: string, day: number): string {
  return addMonthsToIsoDate(`${today.slice(0, 7)}-01`, 0, day);
}

/** A typed day of the month, or null when it is not a whole number from 1 to 31. */
export function parseMonthDay(text: string): number | null {
  if (!/^\d{1,2}$/.test(text.trim())) return null;
  const day = Number(text.trim());
  return day >= 1 && day <= 31 ? day : null;
}

/**
 * Saves the step so Home's "Left after bills" is real on day one. Pay goes into the bank account: this month's pay
 * is recorded when its day has passed (the user just said it is paid then), and the next one is a monthly entry
 * that asks before it is saved. Rent is a monthly entry that asks too, from its next due day. A zero amount is
 * skipped; with no account to use, nothing is saved.
 */
export async function saveStarterMonth(
  input: StarterMonth,
  today = toLocalIsoDate(new Date())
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
    const paid = payDate <= today;
    if (paid) {
      await createTransaction({
        type: 'income',
        accountId: account.id,
        categoryId: salary,
        amountMinor: input.payMinor,
        date: payDate,
        note: 'Pay',
      });
    }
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
    });
  }

  const rent = top('Rent', 'expense');
  if (input.rentMinor > 0 && rent) {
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
    });
  }
}
