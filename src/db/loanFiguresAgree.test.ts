/**
 * Loans on real SQLite after random payments, prepayments, corrections, new rates and their undos: the last point of the
 * net worth line stays the balance You shows, an undo puts back exactly what was there, and what is still to pay is the
 * same on Home, on Scheduled and in the list of unpaid EMIs.
 */
import { createRealDataTestDb, type AsyncDb } from '@/test-support/realDataTestDb';
import { REAL_TIMERS } from '@/test-support/realTimers';

jest.setTimeout(120000);

let mockDb: AsyncDb;
jest.mock('@/db/client', () => ({ getDb: async () => mockDb }));
jest.mock('@/lib/notifications', () => ({ rebuildNotifications: async () => true }));

import { CREATE_TABLES_SQL } from '@/db/schema';
import { listAccounts, listCategories } from '@/db/ledger';
import {
  applyPrepayment,
  applyRateChange,
  correctLoan,
  createLoan,
  getLastLoanChange,
  getLoanProgress,
  listLoans,
  listPendingLoanPayments,
  listUnpaidEmis,
  payDueInstallments,
  payInstallment,
  undoInstallmentPayment,
  undoLoanChange,
} from '@/db/loans';
import { createRecurringRule, listRecurringRules } from '@/db/recurring';
import { getNetWorthTrend, getStillToPayParts, trackedBalanceParts } from '@/db/reports';
import { clearReadCache } from '@/db/readCache';
import { resetSettingsCache, setDefaultCurrency } from '@/db/settings';
import { buildPlanData } from '@/features/plan/planData';
import { addDaysToIsoDate, addMonthsToIsoDate, toLocalIsoDate } from '@/lib/date';

// Scheduled looks 30 days ahead, so on the 1st of a 31-day month it cannot list the 31st that Home counts. A fixed
// mid-month day keeps the whole month inside both.
jest.useFakeTimers({ doNotFake: REAL_TIMERS, now: new Date(2027, 0, 15, 12) });
const TODAY = toLocalIsoDate(new Date());

function random(seed: number) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { next, int: (min: number, max: number) => min + Math.floor(next() * (max - min + 1)) };
}

const state = async () =>
  JSON.stringify([
    await mockDb.getAllAsync('SELECT * FROM loans ORDER BY id'),
    await mockDb.getAllAsync('SELECT * FROM loan_payments ORDER BY loan_id, installment_number'),
    await mockDb.getAllAsync(
      'SELECT id, type, account_id, amount_minor, date, loan_tx_kind FROM transactions ORDER BY id'
    ),
    await mockDb.getAllAsync('SELECT id FROM loan_changes ORDER BY rowid'),
  ]);

async function expectAgreement(where: string) {
  clearReadCache();
  const [loans, accounts, progress] = await Promise.all([listLoans(), listAccounts(), getLoanProgress()]);
  const parts = trackedBalanceParts({ accounts, loans, people: [], defaultCurrency: 'INR' });
  const now = (await getNetWorthTrend(3))[2].netWorthMinor;
  expect([where, now]).toEqual([where, parts.accountsMinor + parts.loansMinor]);

  const until = addDaysToIsoDate(TODAY, 29);
  const plan = buildPlanData({
    hideAmounts: false,
    rules: await listRecurringRules(),
    loans,
    progress,
    categories: await listCategories(true),
    accounts,
    cardCycles: [],
    currency: 'INR',
    loanPayments: await listPendingLoanPayments(until),
    today: TODAY,
  });
  const monthEnd = addDaysToIsoDate(addMonthsToIsoDate(`${TODAY.slice(0, 7)}-01`, 1), -1);
  const owed = await getStillToPayParts(TODAY);
  const scheduled = new Map<string, { count: number; totalMinor: number }>();
  for (const item of plan.schedule.days.flatMap((d) => d.items)) {
    if (item.dueDate > monthEnd || item.kind === 'income' || item.kind === 'transfer') continue;
    const key = item.loanId ? `loan-${item.loanId}` : item.ruleId!;
    const row = scheduled.get(key) ?? { count: 0, totalMinor: 0 };
    scheduled.set(key, { count: row.count + 1, totalMinor: row.totalMinor + item.amountMinor });
  }
  const sorted = (m: ReadonlyMap<string, unknown>) => [...m].sort(([a], [b]) => (a < b ? -1 : 1));
  expect([where, sorted(scheduled)]).toEqual([where, sorted(owed)]);
  const emis = (await listUnpaidEmis(monthEnd)).reduce((sum, e) => sum + e.emiAmountMinor, 0);
  const onHome = [...owed].reduce((sum, [k, p]) => (k.startsWith('loan-') ? sum + p.totalMinor : sum), 0);
  expect([where, emis]).toEqual([where, onHome]);
}

/** What the seeds got through, so a change that refuses everything is noticed. */
const done = { undone: 0, corrected: 0, prepaid: 0 };
afterAll(() => expect(Math.min(done.undone, done.corrected, done.prepaid)).toBeGreaterThan(20));

it.each(Array.from({ length: 20 }, (_, i) => i + 1))('seed %i', async (seed) => {
  const r = random(seed * 6151);
  mockDb = createRealDataTestDb();
  await mockDb.execAsync(CREATE_TABLES_SQL);
  resetSettingsCache();
  clearReadCache();
  await setDefaultCurrency('INR');
  await mockDb.runAsync(
    "INSERT INTO accounts (id, name, type, currency, opening_balance_minor) VALUES ('a', 'Bank', 'bank', 'INR', 90000000)"
  );
  await mockDb.runAsync("INSERT INTO categories (id, name, kind) VALUES ('c', 'Loan EMI', 'expense')");
  await mockDb.runAsync("INSERT INTO categories (id, name, kind) VALUES ('i', 'Loan Repayment', 'income')");
  for (const direction of ['borrowed', 'lent'] as const) {
    const start = addDaysToIsoDate(TODAY, -r.int(10, 400));
    await createLoan({
      direction,
      counterparty: direction,
      principalMinor: r.int(5_000, 900_000) * 100,
      interestRateAnnualBp: r.int(0, 2400),
      tenureMonths: r.int(3, 48),
      startDate: start,
      rateType: 'floating',
      ...(direction === 'borrowed' ? { assetLabel: 'Car', assetValueMinor: 40_000_000 } : {}),
      ...(r.next() < 0.4 ? { alreadyPaidInstallments: 1 } : {}),
    });
  }
  for (const frequency of ['weekly', 'monthly'] as const)
    await createRecurringRule({
      type: 'expense',
      accountId: 'a',
      categoryId: 'c',
      amountMinor: 50_000,
      note: frequency,
      frequency,
      intervalCount: 1,
      nextRunDate: addDaysToIsoDate(TODAY, r.int(0, 12)),
    });
  await expectAgreement('start');

  for (let step = 0; step < 40; step++) {
    const loans = (await listLoans()).filter((l) => l.status !== 'closed');
    if (loans.length === 0) break;
    const loan = loans[r.int(0, loans.length - 1)];
    const unpaid = await mockDb.getAllAsync<{ id: string; due_date: string }>(
      "SELECT id, due_date FROM loan_payments WHERE loan_id = ? AND status != 'paid' ORDER BY installment_number",
      [loan.id]
    );
    const pay = { accountId: 'a', categoryId: loan.direction === 'borrowed' ? 'c' : 'i' };
    const before = await state();
    const roll = r.next();
    let what = '';
    try {
      if (roll < 0.25) {
        what = 'pay';
        await payInstallment(unpaid[0].id, {
          ...pay,
          paidDate: unpaid[0].due_date < TODAY ? unpaid[0].due_date : TODAY,
        });
        if (r.next() < 0.4) {
          await undoInstallmentPayment(unpaid[0].id);
          const after = JSON.parse(await state()) as Record<string, unknown>[][];
          const was = JSON.parse(before) as Record<string, unknown>[][];
          expect([seed, step, after[0]]).toEqual([seed, step, was[0]]);
        }
      } else if (roll < 0.4) {
        what = 'pay all due';
        await payDueInstallments(loan.id, { ...pay, today: TODAY });
      } else if (roll < 0.8) {
        what = roll < 0.6 ? 'prepay' : 'correct';
        const whole = Math.floor(loan.outstandingPrincipalMinor / 100);
        if (what === 'prepay') {
          await applyPrepayment(loan.id, {
            ...pay,
            amountMinor: r.int(1, Math.max(1, Math.floor(whole / (r.next() < 0.1 ? 1 : 4)))) * 100,
            date: TODAY,
            chargeAmountMinor: r.int(0, 3) * 10_000,
          });
          done.prepaid++;
        } else {
          await correctLoan(loan.id, {
            counterparty: loan.counterparty,
            emiMinor: Math.round((loan.emiAmountMinor * r.int(90, 130)) / 10_000) * 100,
            outstandingMinor: Math.max(1, Math.round((whole * r.int(80, 120)) / 100)) * 100,
          });
          done.corrected++;
        }
        await expectAgreement(`${seed}/${step} ${what}`);
        if (r.next() < 0.6) {
          const last = await getLastLoanChange(loan.id);
          expect(last?.blockedReason ?? null).toBeNull();
          await undoLoanChange(loan.id, last!.id);
          expect([seed, step, await state()]).toEqual([seed, step, before]);
          done.undone++;
        }
      } else {
        what = 'rate';
        await applyRateChange(loan.id, {
          newAnnualRateBp: r.int(0, 2400),
          effectiveDate: TODAY,
          mode: r.next() < 0.5 ? 'keepEmi' : 'keepTenure',
        });
      }
    } catch (e) {
      // Refused as the screens say it is, and nothing changed.
      expect(String((e as Error).message)).toMatch(
        /first\. This would change|never pay off|never clear|cover|No EMI/i
      );
      expect([seed, step, await state()]).toEqual([seed, step, before]);
    }
    await expectAgreement(`${seed}/${step} ${what}`);
  }
});
