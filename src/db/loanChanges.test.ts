/**
 * Putting a loan right: the latest prepayment and an edit of the bank's figures come off exactly, paid EMIs are never
 * touched, a late fee goes with its EMI, and catching up on due EMIs is one step with one undo.
 */
import { createRealDataTestDb } from '@/test-support/realDataTestDb';

const mockTestDb = createRealDataTestDb();
jest.mock('@/db/client', () => ({ getDb: async () => mockTestDb }));
jest.mock('@/lib/notifications', () => ({ rebuildNotifications: async () => true }));

import { CREATE_TABLES_SQL } from '@/db/schema';
import { createAccount, createCategory } from '@/db/ledger';
import {
  applyPrepayment,
  applyRateChange,
  correctLoan,
  createLoan,
  deleteLoan,
  getLastLoanChange,
  getLoanById,
  getLoanSchedule,
  payDueInstallments,
  payInstallment,
  previewLoanCorrection,
  restoreLoan,
  undoInstallmentPayment,
  undoInstallmentPayments,
  undoLoanChange,
  undoLoanCorrection,
} from '@/db/loans';
import { getNetWorthTrend } from '@/db/reports';
import { setDefaultCurrency } from '@/db/settings';
import { buildBackupSnapshot, restoreFromSnapshot } from '@/lib/backup';
import { addDaysToIsoDate, addMonthsToIsoDate, toLocalIsoDate } from '@/lib/date';

const today = toLocalIsoDate(new Date());
const start = addMonthsToIsoDate(today, -5);
let bank: string;
let cash: string;
let emi: string;
let fees: string;

beforeAll(async () => {
  await mockTestDb.execAsync(CREATE_TABLES_SQL);
  await setDefaultCurrency('INR');
  bank = (await createAccount({ name: 'Bank', type: 'bank', openingBalanceMinor: 100_000_000 })).id;
  cash = (await createAccount({ name: 'Cash', type: 'cash' })).id;
  emi = (await createCategory({ name: 'Loan EMI', kind: 'expense' })).id;
  fees = (await createCategory({ name: 'Fees & Charges', kind: 'expense' })).id;
});

/** Everything money-related, row for row: an undo has to bring back exactly this. */
async function ledger() {
  const out: unknown[] = [];
  for (const table of ['loans', 'loan_payments', 'loan_changes', 'transactions'])
    out.push(await mockTestDb.getAllAsync(`SELECT * FROM ${table} ORDER BY id`));
  return JSON.stringify(out);
}

const homeLoan = () =>
  createLoan({
    direction: 'borrowed',
    counterparty: 'HDFC',
    principalMinor: 60_000_000,
    interestRateAnnualBp: 900,
    tenureMonths: 60,
    startDate: start,
    emiStartDate: addMonthsToIsoDate(start, 1),
    rateType: 'floating',
    linkedAccountId: bank,
  });
/** A prepayment waits for the EMIs already due, so these start with them recorded. */
async function paidUpLoan() {
  const loan = await homeLoan();
  await payDueInstallments(loan.id, { accountId: bank, categoryId: emi });
  return (await getLoanById(loan.id))!;
}
const prepay = (loanId: string, amountMinor: number, date = today, chargeAmountMinor?: number) =>
  applyPrepayment(loanId, { amountMinor, accountId: bank, categoryId: emi, date, chargeAmountMinor });

describe('undoing a prepayment', () => {
  it('puts back the schedule, the balance and the account, one prepayment at a time, after a backup too', async () => {
    const loan = await paidUpLoan();
    const before = await ledger();
    const date = addDaysToIsoDate(today, -20);
    await prepay(loan.id, 5_000_000, date, 10_000);
    const afterOne = await ledger();
    expect(await getLastLoanChange(loan.id)).toMatchObject({
      kind: 'prepayment',
      date,
      amountMinor: 5_000_000,
      blockedReason: null,
    });
    const older = (await getLastLoanChange(loan.id))!.id;
    await prepay(loan.id, 1_000_000);
    await expect(undoLoanChange(loan.id, older)).rejects.toThrow('no longer the latest');

    await restoreFromSnapshot(JSON.parse(JSON.stringify(await buildBackupSnapshot())));
    await undoLoanChange(loan.id, (await getLastLoanChange(loan.id))!.id);
    expect(await ledger()).toBe(afterOne);
    await undoLoanChange(loan.id, older);
    expect(await ledger()).toBe(before);
    expect(await getLastLoanChange(loan.id)).toBeNull();
  });

  it('reopens a loan the prepayment closed', async () => {
    const loan = await paidUpLoan();
    const before = await ledger();
    await prepay(loan.id, loan.outstandingPrincipalMinor);
    expect((await getLoanById(loan.id))?.status).toBe('closed');
    await undoLoanChange(loan.id, (await getLastLoanChange(loan.id))!.id);
    expect(await ledger()).toBe(before);
  });

  it('waits for EMIs recorded after it, and refuses once the rate changed', async () => {
    const loan = await paidUpLoan();
    await prepay(loan.id, 5_000_000);
    const change = (await getLastLoanChange(loan.id))!;
    const next = (await getLoanSchedule(loan.id)).find((p) => p.status !== 'paid')!;
    await payInstallment(next.id, { accountId: bank, categoryId: emi, paidDate: today });
    await expect(undoLoanChange(loan.id, change.id)).rejects.toThrow('Undo those first');
    await undoInstallmentPayment(next.id);
    expect((await getLastLoanChange(loan.id))?.blockedReason).toBeNull();
    await applyRateChange(loan.id, { newAnnualRateBp: 1000, effectiveDate: today });
    const kept = await ledger();
    await expect(undoLoanChange(loan.id, change.id)).rejects.toThrow('changed again since');
    expect(await ledger()).toBe(kept);
  });

  it('offers nothing for a prepayment saved before this was kept', async () => {
    // New today, so nothing is due: the prepayment alone is what stops the delete.
    const loan = await createLoan({
      direction: 'borrowed',
      counterparty: 'HDFC',
      principalMinor: 60_000_000,
      interestRateAnnualBp: 900,
      tenureMonths: 60,
      startDate: today,
      emiStartDate: addMonthsToIsoDate(today, 1),
      rateType: 'floating',
      linkedAccountId: bank,
    });
    await prepay(loan.id, 5_000_000);
    await mockTestDb.runAsync('DELETE FROM loan_changes WHERE loan_id = ?', [loan.id]);
    expect(await getLastLoanChange(loan.id)).toBeNull();
    await expect(deleteLoan(loan.id)).rejects.toThrow('recorded prepayment');
  });

  it('won’t date one before the loan started', async () => {
    const loan = await paidUpLoan();
    await expect(prepay(loan.id, 100_000, addDaysToIsoDate(start, -1))).rejects.toThrow('before the loan');
  });
});

describe('editing a loan to the bank’s figures', () => {
  it('rebuilds only unpaid EMIs, records nothing in an account, and leaves past months alone', async () => {
    const loan = await homeLoan();
    const schedule = await getLoanSchedule(loan.id);
    for (const p of schedule.slice(0, 2))
      await payInstallment(p.id, { accountId: bank, categoryId: emi, paidDate: p.dueDate });
    const before = await ledger();
    const worth = await getNetWorthTrend(3);
    const outstandingMinor = (await getLoanById(loan.id))!.outstandingPrincipalMinor + 123_455;
    const figures = { emiMinor: 1_300_000, outstandingMinor };
    const preview = await previewLoanCorrection(loan.id, figures);
    const edit = await correctLoan(loan.id, { counterparty: ' HDFC Home ', ...figures });

    expect(await getLoanById(loan.id)).toMatchObject({
      counterparty: 'HDFC Home',
      emiAmountMinor: 1_300_000,
      outstandingPrincipalMinor: outstandingMinor,
    });
    const rebuilt = await getLoanSchedule(loan.id);
    const unpaid = rebuilt.slice(2);
    expect(rebuilt.slice(0, 2).every((p) => p.status === 'paid')).toBe(true);
    expect(unpaid[0].dueDate).toBe(schedule[2].dueDate);
    expect(unpaid.reduce((sum, p) => sum + p.principalComponentMinor, 0)).toBe(outstandingMinor);
    expect(preview).toEqual({ remainingCount: unpaid.length, payoffDate: unpaid.at(-1)!.dueDate });
    const now = await getNetWorthTrend(3);
    expect(now.slice(0, 2)).toEqual(worth.slice(0, 2));
    expect(now[2].netWorthMinor - worth[2].netWorthMinor).toBe(-123_455);

    await undoLoanCorrection(edit);
    expect(await ledger()).toBe(before);
  });

  it('changes just the name without touching the schedule', async () => {
    const loan = await homeLoan();
    const before = await ledger();
    const edit = await correctLoan(loan.id, {
      counterparty: 'SBI',
      emiMinor: loan.emiAmountMinor,
      outstandingMinor: loan.outstandingPrincipalMinor,
    });
    expect(edit.changeId).toBeNull();
    await undoLoanCorrection(edit);
    expect(await ledger()).toBe(before);
  });

  it('refuses an EMI that never clears it, and keeps the kept state through delete and undo', async () => {
    const loan = await homeLoan();
    const figures = { counterparty: 'HDFC', outstandingMinor: loan.outstandingPrincipalMinor };
    const before = await ledger();
    await expect(correctLoan(loan.id, { ...figures, emiMinor: 10_000 })).rejects.toThrow('never pay off');
    for (const wrong of [0, -100, 0.5, NaN, Number.MAX_SAFE_INTEGER]) {
      const before = await ledger();
      await expect(correctLoan(loan.id, { ...figures, emiMinor: wrong })).rejects.toThrow('valid EMI');
      await expect(
        correctLoan(loan.id, { ...figures, emiMinor: 1_400_000, outstandingMinor: wrong })
      ).rejects.toThrow('what is still owed');
      expect(await ledger()).toBe(before);
    }
    expect(await ledger()).toBe(before);
    await correctLoan(loan.id, { ...figures, emiMinor: 1_400_000 });
    const edited = await ledger();
    await restoreLoan(await deleteLoan(loan.id));
    expect(await ledger()).toBe(edited);
  });
});

describe('recording EMIs', () => {
  it('takes one EMI from another account with a late fee, and undoes both', async () => {
    const loan = await homeLoan();
    const before = await ledger();
    const [first] = await getLoanSchedule(loan.id);
    await payInstallment(first.id, {
      accountId: cash,
      categoryId: emi,
      paidDate: today,
      lateFee: { amountMinor: 59_000, categoryId: fees },
    });
    const rows = await mockTestDb.getAllAsync<{ amount_minor: number; category_id: string; type: string }>(
      'SELECT * FROM transactions WHERE account_id = ? ORDER BY amount_minor',
      [cash]
    );
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ amount_minor: 59_000, category_id: fees, type: 'expense' });
    expect((await getLoanById(loan.id))?.linkedAccountId).toBe(bank);
    await undoInstallmentPayment(first.id);
    expect(await ledger()).toBe(before);
  });

  it('marks everything due paid on its own due date, and undoes it in one go', async () => {
    const loan = await homeLoan();
    const before = await ledger();
    const due = (await getLoanSchedule(loan.id)).filter((p) => p.dueDate <= today);
    const ids = await payDueInstallments(loan.id, { accountId: bank, categoryId: emi });
    expect(ids).toEqual(due.map((p) => p.id));
    const after = await getLoanSchedule(loan.id);
    expect(after.slice(0, ids.length).every((p) => p.status === 'paid' && p.paidDate === p.dueDate)).toBe(
      true
    );
    expect(after[ids.length].status).toBe('pending');
    await expect(payDueInstallments(loan.id, { accountId: bank, categoryId: emi })).rejects.toThrow('No EMI');
    await undoInstallmentPayments(ids);
    expect(await ledger()).toBe(before);
  });
});

it('keeps a loan due on the 31st on its days through an edit, a prepayment and both undos', async () => {
  const loan = await createLoan({
    direction: 'borrowed',
    counterparty: 'Month end',
    principalMinor: 12_000_000,
    interestRateAnnualBp: 1000,
    tenureMonths: 24,
    startDate: today,
    emiStartDate: '2030-01-31',
    linkedAccountId: bank,
  });
  const days = async () => (await getLoanSchedule(loan.id)).slice(0, 4).map((p) => p.dueDate);
  const monthEnds = ['2030-01-31', '2030-02-28', '2030-03-31', '2030-04-30'];
  const before = await ledger();
  expect(await days()).toEqual(monthEnds);
  await correctLoan(loan.id, {
    counterparty: 'Month end',
    emiMinor: loan.emiAmountMinor + 10_000,
    outstandingMinor: loan.outstandingPrincipalMinor - 77,
  });
  expect(await days()).toEqual(monthEnds);
  await prepay(loan.id, 1_000_000);
  expect(await days()).toEqual(monthEnds);
  for (const kind of ['prepayment', 'correction']) {
    const last = (await getLastLoanChange(loan.id))!;
    expect(last.kind).toBe(kind);
    await undoLoanChange(loan.id, last.id);
    await expect(undoLoanChange(loan.id, last.id)).rejects.toThrow('no longer the latest');
  }
  expect(await ledger()).toBe(before);
});

it('refuses a late fee on a loan you gave, and one that is not an amount, writing nothing', async () => {
  const lent = await createLoan({
    direction: 'lent',
    counterparty: 'Asha',
    principalMinor: 1_000_000,
    interestRateAnnualBp: 0,
    tenureMonths: 10,
    startDate: today,
    linkedAccountId: bank,
  });
  const pay = (await createCategory({ name: 'Loan Repayment', kind: 'income' })).id;
  const before = await ledger();
  const [first] = await getLoanSchedule(lent.id);
  const withFee = (amountMinor: number) =>
    payInstallment(first.id, {
      accountId: bank,
      categoryId: pay,
      paidDate: today,
      lateFee: { amountMinor, categoryId: fees },
    });
  await expect(withFee(100)).rejects.toThrow('an EMI you pay');
  await expect(withFee(NaN)).rejects.toThrow('valid late fee');
  expect(await ledger()).toBe(before);
});
