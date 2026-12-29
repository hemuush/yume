/**
 * Multi-table writes run in withTransactionAsync (client.ts); nested calls must use its `tx`, not the outer `db`
 * (queue deadlock). Runs each write path on real SQLite so a bad `tx` wire-up fails a test, not hangs the app.
 */
import { createRealDataTestDb } from '@/test-support/realDataTestDb';

const mockTestDb = createRealDataTestDb();
jest.mock('@/db/client', () => ({
  getDb: async () => mockTestDb,
}));
// loans.ts schedules an OS notification on every write; expo-notifications has no device under Jest, so it's
// stubbed (notifications are covered elsewhere).
jest.mock('@/lib/notifications', () => ({ rebuildNotifications: async () => {} }));

import { CREATE_TABLES_SQL } from '@/db/schema';
import { createAccount, createCategory, createTransaction, listTransactions } from '@/db/ledger';
import {
  createLoan,
  getLoanSchedule,
  payInstallment,
  undoInstallmentPayment,
  applyRateChange,
  applyPrepayment,
  getLoanById,
  deleteLoan,
  restoreLoan,
  updateLoanAsset,
  updateLoanAccount,
} from '@/db/loans';
import {
  createPerson,
  recordMoneyGivenToPerson,
  recordMoneyReceivedFromPerson,
  getPersonLedger,
  undoPersonTransaction,
  addLedgerEntry,
  deleteLedgerEntry,
} from '@/db/people';
import { buildBackupSnapshot, restoreFromSnapshot } from '@/lib/backup';
import { addMonthsToIsoDate } from '@/lib/date';

describe('transaction-wrapped writes against a real SQLite engine', () => {
  let accountId: string;
  let expenseCategoryId: string;
  let incomeCategoryId: string;

  beforeAll(async () => {
    await mockTestDb.execAsync(CREATE_TABLES_SQL);
    const account = await createAccount({
      name: 'Bank',
      type: 'bank',
      currency: 'INR',
      openingBalanceMinor: 0,
    });
    accountId = account.id;
    expenseCategoryId = (await createCategory({ name: 'Loan EMI', kind: 'expense' })).id;
    incomeCategoryId = (await createCategory({ name: 'Salary', kind: 'income' })).id;
  });

  it('createLoan with a disbursement inserts the transaction, loan, and full schedule as one unit', async () => {
    const loan = await createLoan({
      direction: 'borrowed',
      counterparty: 'HDFC',
      principalMinor: 1200000,
      interestRateAnnualBp: 900,
      tenureMonths: 12,
      startDate: '2026-01-01',
      disbursement: { accountId, categoryId: incomeCategoryId },
    });
    const schedule = await getLoanSchedule(loan.id);
    expect(schedule).toHaveLength(12);
    expect(loan.assetLabel).toBeNull();
    expect(loan.assetValueMinor).toBeNull();
    const txs = await listTransactions({ limit: 1000 });
    expect(txs.some((t) => t.note.includes('Loan disbursement'))).toBe(true);
  });

  it('payInstallment, undoInstallmentPayment, applyRateChange, and applyPrepayment all round-trip correctly', async () => {
    const loan = await createLoan({
      direction: 'borrowed',
      counterparty: 'SBI',
      principalMinor: 600000,
      interestRateAnnualBp: 1000,
      tenureMonths: 6,
      startDate: '2026-01-01',
      rateType: 'floating',
      disbursement: { accountId, categoryId: incomeCategoryId },
    });

    let schedule = await getLoanSchedule(loan.id);
    await payInstallment(schedule[0].id, {
      accountId,
      categoryId: expenseCategoryId,
      paidDate: '2026-02-01',
    });
    schedule = await getLoanSchedule(loan.id);
    expect(schedule[0].status).toBe('paid');
    let freshLoan = await getLoanById(loan.id);
    expect(freshLoan!.outstandingPrincipalMinor).toBe(schedule[0].outstandingAfterMinor);

    await undoInstallmentPayment(schedule[0].id);
    schedule = await getLoanSchedule(loan.id);
    expect(schedule[0].status).toBe('pending');
    freshLoan = await getLoanById(loan.id);
    expect(freshLoan!.outstandingPrincipalMinor).toBe(600000);

    await applyRateChange(loan.id, { newAnnualRateBp: 1100, effectiveDate: '2026-01-01' });
    schedule = await getLoanSchedule(loan.id);
    // A higher rate at a fixed EMI can add an installment or two: only check the regenerated schedule is
    // well-formed (sequential, resolves to zero); loan.test.ts owns the amortization math.
    expect(schedule.length).toBeGreaterThanOrEqual(6);
    expect(schedule.map((p) => p.installmentNumber)).toEqual(
      Array.from({ length: schedule.length }, (_, i) => i + 1)
    );
    expect(schedule[schedule.length - 1].outstandingAfterMinor).toBe(0);

    await applyPrepayment(loan.id, {
      amountMinor: 100000,
      accountId,
      categoryId: expenseCategoryId,
      date: '2026-01-01',
    });
    freshLoan = await getLoanById(loan.id);
    expect(freshLoan!.outstandingPrincipalMinor).toBeLessThan(600000);
  });

  it('undoInstallmentPayment refuses to undo an installment out of order while a later one is still paid', async () => {
    const loan = await createLoan({
      direction: 'borrowed',
      counterparty: 'OrderGuard Bank',
      principalMinor: 300000,
      interestRateAnnualBp: 800,
      tenureMonths: 6,
      startDate: '2026-01-01',
      disbursement: { accountId, categoryId: incomeCategoryId },
    });
    const schedule = await getLoanSchedule(loan.id);
    await payInstallment(schedule[0].id, {
      accountId,
      categoryId: expenseCategoryId,
      paidDate: '2026-02-01',
    });
    await payInstallment(schedule[1].id, {
      accountId,
      categoryId: expenseCategoryId,
      paidDate: '2026-03-01',
    });

    // #1 and the later #2 are both paid: undoing #1 first would leave #2's interest computed against a
    // balance that no longer matches reality.
    await expect(undoInstallmentPayment(schedule[0].id)).rejects.toThrow('out of order');

    // The correct order — undo #2 (most recent) first — must still work.
    await undoInstallmentPayment(schedule[1].id);
    const after = await getLoanSchedule(loan.id);
    expect(after[0].status).toBe('paid');
    expect(after[1].status).toBe('pending');
  });

  it('applyRateChange refuses to touch a fixed-rate loan', async () => {
    const loan = await createLoan({
      direction: 'borrowed',
      counterparty: 'FixedRate Bank',
      principalMinor: 200000,
      interestRateAnnualBp: 800,
      tenureMonths: 12,
      startDate: '2026-01-01',
      rateType: 'fixed',
      disbursement: { accountId, categoryId: incomeCategoryId },
    });
    await expect(
      applyRateChange(loan.id, { newAnnualRateBp: 900, effectiveDate: '2026-02-01' })
    ).rejects.toThrow('floating-rate');
    const fresh = await getLoanById(loan.id);
    expect(fresh!.interestRateAnnualBp).toBe(800); // untouched
  });

  it('applyRateChange keepTenure mode changes the EMI instead of the tenure', async () => {
    const loan = await createLoan({
      direction: 'borrowed',
      counterparty: 'KeepTenure Bank',
      principalMinor: 1000000,
      interestRateAnnualBp: 900,
      tenureMonths: 24,
      startDate: '2026-01-01',
      rateType: 'floating',
      disbursement: { accountId, categoryId: incomeCategoryId },
    });
    const originalEmi = loan.emiAmountMinor;

    // Rate drops: keepTenure should lower the EMI and keep exactly 24 installments; keepEmi (default, tested
    // elsewhere) would keep the EMI and finish early.
    await applyRateChange(loan.id, { newAnnualRateBp: 700, effectiveDate: '2026-01-01', mode: 'keepTenure' });
    const schedule = await getLoanSchedule(loan.id);
    const fresh = await getLoanById(loan.id);

    expect(schedule).toHaveLength(24);
    expect(schedule[schedule.length - 1].installmentNumber).toBe(24);
    expect(schedule[schedule.length - 1].outstandingAfterMinor).toBe(0);
    expect(fresh!.emiAmountMinor).toBeLessThan(originalEmi);
    expect(fresh!.interestRateAnnualBp).toBe(700);
    // Every installment in the regenerated schedule uses the new, lower EMI.
    expect(schedule.every((p) => p.emiAmountMinor <= originalEmi)).toBe(true);
  });

  // The whole-rupee EMI is rounded down, so its last instalment carries a few rupees more. A rebuilt schedule must
  // carry them the same way, not in an extra instalment of its own.
  it.each([
    [
      'a tiny rate cut',
      async (id: string) => applyRateChange(id, { newAnnualRateBp: 899, effectiveDate: '2026-01-01' }),
    ],
    [
      'a tiny prepayment',
      async (id: string) => {
        const summary = await applyPrepayment(id, {
          amountMinor: 100,
          accountId,
          categoryId: expenseCategoryId,
          date: '2026-01-01',
        });
        expect(summary.newRemainingCount).toBeLessThanOrEqual(summary.oldRemainingCount);
      },
    ],
  ])('%s never adds an instalment to the schedule', async (_name, change) => {
    for (const principalMinor of [10007_00, 12345_00, 20011_00, 100000_00, 123457_00, 250001_00, 499999_00]) {
      const loan = await createLoan({
        direction: 'borrowed',
        counterparty: 'Rounding Bank',
        principalMinor,
        interestRateAnnualBp: 900,
        tenureMonths: 12,
        startDate: '2026-01-01',
        rateType: 'floating',
        disbursement: { accountId, categoryId: incomeCategoryId },
      });
      await change(loan.id);
      const schedule = await getLoanSchedule(loan.id);
      const last = schedule[schedule.length - 1];
      expect(schedule.length).toBeLessThanOrEqual(12);
      expect(last.outstandingAfterMinor).toBe(0);
      expect(last.emiAmountMinor).toBeLessThan(loan.emiAmountMinor + 12_00);
    }
  });

  it('undoing an EMI paid before a prepayment does not add an instalment either', async () => {
    const loan = await createLoan({
      direction: 'borrowed',
      counterparty: 'Undo Bank',
      principalMinor: 123457_00,
      interestRateAnnualBp: 900,
      tenureMonths: 12,
      startDate: '2026-01-01',
      rateType: 'floating',
      disbursement: { accountId, categoryId: incomeCategoryId },
    });
    const [first] = await getLoanSchedule(loan.id);
    await payInstallment(first.id, { accountId, categoryId: expenseCategoryId, paidDate: '2026-02-01' });
    await applyPrepayment(loan.id, {
      amountMinor: 100,
      accountId,
      categoryId: expenseCategoryId,
      date: '2026-02-01',
    });
    await undoInstallmentPayment(first.id);
    const schedule = await getLoanSchedule(loan.id);
    expect(schedule).toHaveLength(12);
    expect(schedule[11].outstandingAfterMinor).toBe(0);
  });

  // A schedule cut short (damaged or old data) is rebuilt in full, not squeezed into the rows it still has.
  it.each([
    [
      'a rate cut',
      (id: string) => applyRateChange(id, { newAnnualRateBp: 850, effectiveDate: '2026-01-01' }),
    ],
    [
      'a prepayment',
      (id: string) =>
        applyPrepayment(id, {
          amountMinor: 1000_00,
          accountId,
          categoryId: expenseCategoryId,
          date: '2026-01-01',
        }),
    ],
  ])('%s on a loan whose schedule stops early does not ask for the rest at once', async (_name, change) => {
    const loan = await createLoan({
      direction: 'borrowed',
      counterparty: 'Short Schedule Bank',
      principalMinor: 120000_00,
      interestRateAnnualBp: 900,
      tenureMonths: 12,
      startDate: '2026-01-01',
      rateType: 'floating',
      disbursement: { accountId, categoryId: incomeCategoryId },
    });
    await mockTestDb.runAsync('DELETE FROM loan_payments WHERE loan_id = ? AND installment_number > 3', [
      loan.id,
    ]);
    await change(loan.id);
    const schedule = await getLoanSchedule(loan.id);
    expect(schedule[schedule.length - 1].outstandingAfterMinor).toBe(0);
    expect(Math.max(...schedule.map((p) => p.emiAmountMinor))).toBeLessThan(loan.emiAmountMinor + 12_00);
  });

  it('applyRateChange records a rate history entry with the given effective date, and rejects a date before the loan started', async () => {
    const loan = await createLoan({
      direction: 'borrowed',
      counterparty: 'RateHistory Bank',
      principalMinor: 500000,
      interestRateAnnualBp: 850,
      tenureMonths: 36,
      startDate: '2026-01-01',
      rateType: 'floating',
      disbursement: { accountId, categoryId: incomeCategoryId },
    });

    await expect(
      applyRateChange(loan.id, { newAnnualRateBp: 800, effectiveDate: '2025-12-01' })
    ).rejects.toThrow('can’t be before the loan itself started');

    // A backdated but valid effective date (the bank actually applied this
    // two "months" ago, only now being entered into Yume).
    await applyRateChange(loan.id, { newAnnualRateBp: 800, effectiveDate: '2026-01-01', mode: 'keepEmi' });
    const history = (await require('@/db/loans').getLoanRateHistory(loan.id)) as any[];
    expect(history).toHaveLength(1);
    expect(history[0].oldRateAnnualBp).toBe(850);
    expect(history[0].newRateAnnualBp).toBe(800);
    expect(history[0].effectiveDate).toBe('2026-01-01');
    expect(history[0].mode).toBe('keepEmi');
  });

  it('createLoan accepts an asset value, and updateLoanAsset can set/change/clear it later', async () => {
    const loan = await createLoan({
      direction: 'borrowed',
      counterparty: 'HDFC Home Loan',
      principalMinor: 2200000_00,
      interestRateAnnualBp: 785,
      tenureMonths: 240,
      startDate: '2026-01-01',
      assetLabel: 'Home',
      assetValueMinor: 3500000_00,
      disbursement: { accountId, categoryId: incomeCategoryId },
    });
    expect(loan.assetLabel).toBe('Home');
    expect(loan.assetValueMinor).toBe(3500000_00);

    await updateLoanAsset(loan.id, { assetLabel: 'Home (revalued)', assetValueMinor: 3800000_00 });
    let fresh = await getLoanById(loan.id);
    expect(fresh!.assetLabel).toBe('Home (revalued)');
    expect(fresh!.assetValueMinor).toBe(3800000_00);

    await expect(updateLoanAsset(loan.id, { assetLabel: 'Home', assetValueMinor: -1 })).rejects.toThrow(
      'non-negative'
    );

    await updateLoanAsset(loan.id, { assetLabel: null, assetValueMinor: null });
    fresh = await getLoanById(loan.id);
    expect(fresh!.assetLabel).toBeNull();
    expect(fresh!.assetValueMinor).toBeNull();
  });

  it('updateLoanAccount changes which account future EMIs debit, rejects an unknown account, and never touches past payments', async () => {
    const otherAccount = await createAccount({
      name: 'Salary Account',
      type: 'bank',
      currency: 'INR',
      openingBalanceMinor: 0,
    });
    const loan = await createLoan({
      direction: 'borrowed',
      counterparty: 'AccountSwitch Bank',
      principalMinor: 120000,
      interestRateAnnualBp: 0,
      tenureMonths: 12,
      startDate: '2026-01-01',
      disbursement: { accountId, categoryId: incomeCategoryId },
    });
    expect(loan.linkedAccountId).toBe(accountId);

    const [firstInstallment] = await getLoanSchedule(loan.id);
    await payInstallment(firstInstallment.id, {
      accountId,
      categoryId: expenseCategoryId,
      paidDate: '2026-02-01',
    });
    // The disbursement and the EMI just paid.
    const entryAccounts = async () =>
      (await listTransactions({ limit: 1000 }))
        .filter((t) => t.note.includes('AccountSwitch Bank'))
        .map((t) => t.accountId);
    expect(await entryAccounts()).toEqual([accountId, accountId]);

    await updateLoanAccount(loan.id, otherAccount.id);
    const fresh = await getLoanById(loan.id);
    expect(fresh!.linkedAccountId).toBe(otherAccount.id);

    // What is already recorded is untouched by the switch.
    expect(await entryAccounts()).toEqual([accountId, accountId]);

    await expect(updateLoanAccount(loan.id, 'not-a-real-account')).rejects.toThrow('Account not found');
  });

  it('applyPrepayment rejects an amount larger than the outstanding balance', async () => {
    const loan = await createLoan({
      direction: 'borrowed',
      counterparty: 'OverpayTest Bank',
      principalMinor: 50000,
      interestRateAnnualBp: 0,
      tenureMonths: 5,
      startDate: '2026-01-01',
      disbursement: { accountId, categoryId: incomeCategoryId },
    });
    await expect(
      applyPrepayment(loan.id, {
        amountMinor: 999999,
        accountId,
        categoryId: expenseCategoryId,
        date: '2026-01-10',
      })
    ).rejects.toThrow('exceed the outstanding balance');
    const fresh = await getLoanById(loan.id);
    expect(fresh!.outstandingPrincipalMinor).toBe(50000); // untouched
    expect(fresh!.status).toBe('active'); // not incorrectly closed
  });

  it('applyPrepayment with a charge records it as a separate expense that never reduces outstanding principal', async () => {
    const loan = await createLoan({
      direction: 'borrowed',
      counterparty: 'ChargeTest Bank',
      principalMinor: 500000,
      interestRateAnnualBp: 800,
      tenureMonths: 24,
      startDate: '2026-01-01',
      rateType: 'fixed',
      disbursement: { accountId, categoryId: incomeCategoryId },
    });
    const before = await getLoanById(loan.id);
    const txsBefore = (await listTransactions({ limit: 1000 })).length;

    await applyPrepayment(loan.id, {
      amountMinor: 100000,
      accountId,
      categoryId: expenseCategoryId,
      date: '2026-01-01',
      chargeAmountMinor: 2360, // e.g. 2% of 100000 + 18% GST on that = 2000 + 360
    });

    const after = await getLoanById(loan.id);
    // The charge must reduce outstanding by nothing beyond the actual
    // prepaid principal — a fee is not a repayment.
    expect(after!.outstandingPrincipalMinor).toBe(before!.outstandingPrincipalMinor - 100000);

    const txs = await listTransactions({ limit: 1000 });
    expect(txs).toHaveLength(txsBefore + 2); // the prepayment itself, plus the separate charge
    const chargeTx = txs.find((t) => t.note === `Prepayment charge — ChargeTest Bank`);
    expect(chargeTx).toBeDefined();
    expect(chargeTx!.type).toBe('expense');
    expect(chargeTx!.amountMinor).toBe(2360);
  });

  it('a loan due on the 31st keeps its real due day through a prepayment and a rate change', async () => {
    const loan = await createLoan({
      direction: 'borrowed',
      counterparty: 'MonthEnd Bank',
      principalMinor: 600000,
      interestRateAnnualBp: 1200,
      tenureMonths: 6,
      startDate: '2026-01-31',
      rateType: 'floating',
      disbursement: { accountId, categoryId: incomeCategoryId },
    });
    let schedule = await getLoanSchedule(loan.id);
    expect(schedule.map((p) => p.dueDate)).toEqual([
      '2026-01-31',
      '2026-02-28',
      '2026-03-31',
      '2026-04-30',
      '2026-05-31',
      '2026-06-30',
    ]);

    // Pay #1 and #2, so the next pending installment would sit right after
    // the clamped Feb 28 — the case that used to lock the schedule onto the 28th.
    await payInstallment(schedule[0].id, {
      accountId,
      categoryId: expenseCategoryId,
      paidDate: '2026-01-31',
    });
    await payInstallment(schedule[1].id, {
      accountId,
      categoryId: expenseCategoryId,
      paidDate: '2026-02-28',
    });

    await applyPrepayment(loan.id, {
      amountMinor: 50000,
      accountId,
      categoryId: expenseCategoryId,
      date: '2026-03-10',
    });
    schedule = await getLoanSchedule(loan.id);
    const pendingAfterPrepay = schedule.filter((p) => p.status === 'pending').map((p) => p.dueDate);
    const realDueDays = ['2026-03-31', '2026-04-30', '2026-05-31', '2026-06-30'];
    expect(pendingAfterPrepay.length).toBeGreaterThan(0);
    expect(pendingAfterPrepay).toEqual(realDueDays.slice(0, pendingAfterPrepay.length));

    await applyRateChange(loan.id, { newAnnualRateBp: 1300, effectiveDate: '2026-03-15' });
    schedule = await getLoanSchedule(loan.id);
    const pendingAfterRate = schedule.filter((p) => p.status === 'pending').map((p) => p.dueDate);
    expect(pendingAfterRate.length).toBeGreaterThan(0);
    expect(pendingAfterRate).toEqual(realDueDays.slice(0, pendingAfterRate.length));
  });

  it('regenerating a schedule stored under the old overflow math snaps its dates back to the real due day', async () => {
    const loan = await createLoan({
      direction: 'borrowed',
      counterparty: 'Legacy Overflow Bank',
      principalMinor: 600000,
      interestRateAnnualBp: 1200,
      tenureMonths: 6,
      startDate: '2026-01-31',
      rateType: 'floating',
      disbursement: { accountId, categoryId: incomeCategoryId },
    });
    // Recreate what an install on the old date math actually stored.
    const legacyDates = ['2026-01-31', '2026-03-03', '2026-03-31', '2026-05-01', '2026-05-31', '2026-07-01'];
    for (let n = 1; n <= 6; n++) {
      await mockTestDb.runAsync(
        'UPDATE loan_payments SET due_date = ? WHERE loan_id = ? AND installment_number = ?',
        [legacyDates[n - 1], loan.id, n]
      );
    }

    await applyRateChange(loan.id, {
      newAnnualRateBp: 1200,
      effectiveDate: '2026-01-31',
      mode: 'keepTenure',
    });

    const schedule = await getLoanSchedule(loan.id);
    expect(schedule.slice(0, 6).map((p) => p.dueDate)).toEqual([
      '2026-01-31',
      '2026-02-28',
      '2026-03-31',
      '2026-04-30',
      '2026-05-31',
      '2026-06-30',
    ]);
    // Every installment, however many the regenerated schedule has, sits on
    // "installment #1 + (n − 1) months", clamped.
    for (const p of schedule) {
      expect(p.dueDate).toBe(addMonthsToIsoDate('2026-01-31', p.installmentNumber - 1));
    }
  });

  it('applyPrepayment with no charge specified behaves exactly as before (backward compatible)', async () => {
    const loan = await createLoan({
      direction: 'borrowed',
      counterparty: 'NoChargeTest Bank',
      principalMinor: 200000,
      interestRateAnnualBp: 0,
      tenureMonths: 10,
      startDate: '2026-01-01',
      rateType: 'floating',
      disbursement: { accountId, categoryId: incomeCategoryId },
    });
    const txsBefore = (await listTransactions({ limit: 1000 })).length;
    await applyPrepayment(loan.id, {
      amountMinor: 50000,
      accountId,
      categoryId: expenseCategoryId,
      date: '2026-01-01',
    });
    const txsAfter = await listTransactions({ limit: 1000 });
    expect(txsAfter).toHaveLength(txsBefore + 1); // only the prepayment itself — no charge transaction at all
    expect(txsAfter.some((t) => t.note === 'Prepayment charge — NoChargeTest Bank')).toBe(false);
  });

  it('applyPrepayment rejects a negative prepayment charge', async () => {
    const loan = await createLoan({
      direction: 'borrowed',
      counterparty: 'NegChargeTest Bank',
      principalMinor: 100000,
      interestRateAnnualBp: 0,
      tenureMonths: 5,
      startDate: '2026-01-01',
      disbursement: { accountId, categoryId: incomeCategoryId },
    });
    await expect(
      applyPrepayment(loan.id, {
        amountMinor: 20000,
        accountId,
        categoryId: expenseCategoryId,
        date: '2026-01-01',
        chargeAmountMinor: -100,
      })
    ).rejects.toThrow('non-negative');
  });

  it('deleteLoan removes a loan with no real payments, but is blocked once a real payment is linked', async () => {
    const misEntered = await createLoan({
      direction: 'borrowed',
      counterparty: 'Mis-entered Test Loan',
      principalMinor: 500000,
      interestRateAnnualBp: 800,
      tenureMonths: 24,
      startDate: '2026-01-01',
      alreadyPaidInstallments: 20, // the exact kind of bad data this guard exists for
    });
    await deleteLoan(misEntered.id);
    expect(await getLoanById(misEntered.id)).toBeNull();
    await expect(deleteLoan(misEntered.id)).rejects.toThrow('already deleted');

    const realLoan = await createLoan({
      direction: 'borrowed',
      counterparty: 'Real Loan',
      principalMinor: 300000,
      interestRateAnnualBp: 800,
      tenureMonths: 12,
      startDate: '2026-01-01',
      disbursement: { accountId, categoryId: incomeCategoryId },
    });
    const sched = await getLoanSchedule(realLoan.id);
    await payInstallment(sched[0].id, { accountId, categoryId: expenseCategoryId, paidDate: '2026-02-01' });
    await expect(deleteLoan(realLoan.id)).rejects.toThrow('Undo those first');
    expect(await getLoanById(realLoan.id)).not.toBeNull();
  });

  it('deleteLoan cascades its disbursement/fee transactions instead of leaving them orphaned', async () => {
    const loan = await createLoan({
      direction: 'borrowed',
      counterparty: 'Cascade Test Loan',
      principalMinor: 200000,
      interestRateAnnualBp: 900,
      tenureMonths: 12,
      startDate: '2026-01-01',
      disbursement: {
        accountId,
        categoryId: incomeCategoryId,
        feeAmountMinor: 1500,
        feeCategoryId: expenseCategoryId,
      },
    });
    // Scoped to this test's loan by counterparty name: the shared in-memory DB accumulates disbursement
    // transactions from every other loan in this describe block (beforeAll runs once).
    const beforeDelete = await listTransactions({ limit: 1000 });
    expect(beforeDelete.some((t) => t.note === 'Loan disbursement — Cascade Test Loan')).toBe(true);
    expect(beforeDelete.some((t) => t.note === 'Loan processing fee — Cascade Test Loan')).toBe(true);

    await deleteLoan(loan.id);

    const afterDelete = await listTransactions({ limit: 1000 });
    expect(afterDelete.some((t) => t.note === 'Loan disbursement — Cascade Test Loan')).toBe(false);
    expect(afterDelete.some((t) => t.note === 'Loan processing fee — Cascade Test Loan')).toBe(false);
  });

  it('undoing a loan delete puts back the loan, its schedule, rate changes and entries exactly', async () => {
    const loan = await createLoan({
      direction: 'borrowed',
      counterparty: 'Undo Test Loan',
      principalMinor: 200000,
      interestRateAnnualBp: 900,
      tenureMonths: 12,
      startDate: '2026-01-01',
      rateType: 'floating',
      disbursement: {
        accountId,
        categoryId: incomeCategoryId,
        feeAmountMinor: 1500,
        feeCategoryId: expenseCategoryId,
      },
    });
    await applyRateChange(loan.id, { newAnnualRateBp: 1100, effectiveDate: '2026-01-01' });
    const { tables: before } = await buildBackupSnapshot();
    expect(before.loan_rate_changes.some((r) => r.loan_id === loan.id)).toBe(true);

    const deleted = await deleteLoan(loan.id);
    const { tables: without } = await buildBackupSnapshot();
    for (const table of ['loan_payments', 'loan_rate_changes', 'transactions'])
      expect(without[table].some((r) => r.loan_id === loan.id)).toBe(false);

    await restoreLoan(deleted);
    const { tables: after } = await buildBackupSnapshot();
    const byId = (rows: { id?: unknown }[]) =>
      [...rows].sort((a, b) => String(a.id).localeCompare(String(b.id)));
    for (const table of Object.keys(before)) expect(byId(after[table])).toEqual(byId(before[table]));
    expect(await mockTestDb.getAllAsync('PRAGMA foreign_key_check')).toEqual([]);

    // A second Undo of the same delete fails whole, leaving the restored loan as it is.
    await expect(restoreLoan(deleted)).rejects.toThrow();
    expect(await getLoanSchedule(loan.id)).toHaveLength(
      before.loan_payments.filter((r) => r.loan_id === loan.id).length
    );
  });

  it('deleteLoan is blocked while a prepayment exists, since prepayments have no undo path yet', async () => {
    const loan = await createLoan({
      direction: 'borrowed',
      counterparty: 'Prepayment Delete Test',
      principalMinor: 300000,
      interestRateAnnualBp: 800,
      tenureMonths: 12,
      startDate: '2026-01-01',
      disbursement: { accountId, categoryId: incomeCategoryId },
    });
    await applyPrepayment(loan.id, {
      amountMinor: 50000,
      accountId,
      categoryId: expenseCategoryId,
      date: '2026-01-01',
    });
    await expect(deleteLoan(loan.id)).rejects.toThrow('prepayment');
    expect(await getLoanById(loan.id)).not.toBeNull();
  });

  it('recordMoneyGivenToPerson creates the expense transaction and the ledger entry together, atomically', async () => {
    const person = await createPerson({ name: 'Kabir' });
    await recordMoneyGivenToPerson({
      personId: person.id,
      accountId,
      categoryId: expenseCategoryId,
      amountMinor: 50000,
      date: '2026-03-01',
      note: 'Dinner',
    });
    const ledger = await getPersonLedger(person.id);
    expect(ledger).toHaveLength(1);
    expect(ledger[0].amountMinor).toBe(50000);
    expect(ledger[0].transactionId).not.toBeNull();

    const txs = await listTransactions({ limit: 1000 });
    const linkedTx = txs.find((t) => t.id === ledger[0].transactionId);
    expect(linkedTx?.type).toBe('expense');
    expect(linkedTx?.amountMinor).toBe(50000);
  });

  it('recordMoneyReceivedFromPerson creates the income transaction and a negative ledger entry, then undoPersonTransaction reverses both', async () => {
    const person = await createPerson({ name: 'Bharat' });
    await recordMoneyReceivedFromPerson({
      personId: person.id,
      accountId,
      categoryId: incomeCategoryId,
      amountMinor: 20000,
      date: '2026-03-05',
    });
    let ledger = await getPersonLedger(person.id);
    expect(ledger).toHaveLength(1);
    expect(ledger[0].amountMinor).toBe(-20000);

    await undoPersonTransaction(ledger[0].transactionId!);
    ledger = await getPersonLedger(person.id);
    expect(ledger).toHaveLength(0);
  });

  it('undoPersonTransaction refuses an ordinary transaction instead of deleting it', async () => {
    const plain = await createTransaction({
      type: 'income',
      accountId,
      categoryId: incomeCategoryId,
      amountMinor: 5000,
      date: '2026-03-06',
    });
    await expect(undoPersonTransaction(plain.id)).rejects.toThrow('isn’t a Friends & family entry');
    expect((await listTransactions({})).some((t) => t.id === plain.id)).toBe(true);
  });

  it('deleteLedgerEntry removes a balance-only entry (no linked transaction) that undoPersonTransaction cannot reach', async () => {
    const person = await createPerson({ name: 'Chetan' });
    const entry = await addLedgerEntry({
      personId: person.id,
      amountMinor: 15000,
      date: '2026-03-10',
      note: 'Cash lent',
    });
    expect(entry.transactionId).toBeNull();

    await deleteLedgerEntry(entry.id);
    const ledger = await getPersonLedger(person.id);
    expect(ledger).toHaveLength(0);
  });

  it('deleteLedgerEntry on an account-linked entry also removes its transaction', async () => {
    const person = await createPerson({ name: 'Deepak' });
    await recordMoneyGivenToPerson({
      personId: person.id,
      accountId,
      categoryId: expenseCategoryId,
      amountMinor: 30000,
      date: '2026-03-11',
      note: 'Movie tickets',
    });
    const [entry] = await getPersonLedger(person.id);
    expect(entry.transactionId).not.toBeNull();

    await deleteLedgerEntry(entry.id);
    const ledger = await getPersonLedger(person.id);
    expect(ledger).toHaveLength(0);
    const txs = await listTransactions({ limit: 1000 });
    expect(txs.some((t) => t.id === entry.transactionId)).toBe(false);
  });

  it('restoreFromSnapshot replaces every table as one transaction', async () => {
    const byId = (rows: { id?: unknown }[]) =>
      [...rows].sort((a, b) => String(a.id).localeCompare(String(b.id)));
    const contents = async () => {
      const { tables } = await buildBackupSnapshot();
      return Object.fromEntries(Object.entries(tables).map(([name, rows]) => [name, byId(rows)]));
    };
    // A restore marks the built-in categories as such, so this one already is.
    await mockTestDb.runAsync('UPDATE categories SET is_system = 1 WHERE id = ?', [expenseCategoryId]);
    const snapshot = await buildBackupSnapshot();
    const original = await contents();
    await createPerson({ name: 'Added after the backup' });
    await createTransaction({
      type: 'expense',
      accountId,
      categoryId: expenseCategoryId,
      amountMinor: 1234,
      date: '2026-03-12',
    });
    const changed = await contents();
    expect(changed).not.toEqual(original);

    // One row that can't be written: nothing of the backup is kept, nothing of the current data is lost.
    await mockTestDb.execAsync(
      "CREATE TRIGGER fail_restore BEFORE INSERT ON categories BEGIN SELECT RAISE(ABORT, 'restore stopped'); END;"
    );
    try {
      await expect(restoreFromSnapshot(snapshot)).rejects.toThrow('restore stopped');
    } finally {
      await mockTestDb.execAsync('DROP TRIGGER fail_restore');
    }
    expect(await contents()).toEqual(changed);

    await restoreFromSnapshot(snapshot);
    expect(await contents()).toEqual(original);
  });
});
