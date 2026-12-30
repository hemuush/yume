/**
 * A prepayment or a new rate never rewrites EMIs that were due before it: past ones are recorded first, and the new
 * rate starts with the first unpaid EMI due on or after its date.
 */
import { createRealDataTestDb } from '@/test-support/realDataTestDb';

const mockTestDb = createRealDataTestDb();
jest.mock('expo-sqlite', () => ({}));
jest.mock('expo-file-system', () => ({}));
jest.mock('@/db/client', () => ({
  ...jest.requireActual('@/db/client'),
  getDb: async () => mockTestDb,
}));
jest.mock('@/lib/notifications', () => ({ rebuildNotifications: async () => {} }));

import { CREATE_TABLES_SQL } from '@/db/schema';
import { createAccount, createCategory } from '@/db/ledger';
import {
  applyPrepayment,
  applyRateChange,
  createLoan,
  getLoanById,
  getLoanSchedule,
  payDueInstallments,
  payInstallment,
  undoInstallmentPayments,
} from '@/db/loans';
import { setDefaultCurrency } from '@/db/settings';

let accountId: string;
let categoryId: string;

beforeAll(async () => {
  await mockTestDb.execAsync(CREATE_TABLES_SQL);
  await setDefaultCurrency('INR');
  accountId = (await createAccount({ name: 'Bank', type: 'bank', currency: 'INR', openingBalanceMinor: 0 }))
    .id;
  categoryId = (await createCategory({ name: 'Loan EMI', kind: 'expense', sortOrder: 1 })).id;
});

/** ₹6,00,000 at 9% over 60 months, first EMI due 5 February `year`. */
const makeLoan = (year = 2026) =>
  createLoan({
    direction: 'borrowed',
    counterparty: 'HDFC',
    principalMinor: 60000000,
    interestRateAnnualBp: 900,
    tenureMonths: 60,
    startDate: `${year}-01-05`,
    emiStartDate: `${year}-02-05`,
    rateType: 'floating',
    linkedAccountId: accountId,
  });
const prepay = (loanId: string, date: string) =>
  applyPrepayment(loanId, { amountMinor: 20000000, accountId, categoryId, date });
const payFirst = async (loanId: string, count: number) => {
  for (const p of (await getLoanSchedule(loanId)).slice(0, count)) {
    await payInstallment(p.id, { accountId, categoryId, paidDate: p.dueDate });
  }
};
const amounts = async (loanId: string) =>
  (await getLoanSchedule(loanId)).map((p) => [p.dueDate, p.interestComponentMinor, p.outstandingAfterMinor]);

describe('EMIs due before a prepayment or a new rate', () => {
  it('blocks both until they are recorded, and changes nothing', async () => {
    const loan = await makeLoan();
    const before = await amounts(loan.id);
    await expect(prepay(loan.id, '2026-04-20')).rejects.toThrow('Record the 3 EMIs due since');
    await expect(
      applyRateChange(loan.id, { newAnnualRateBp: 1100, effectiveDate: '2026-04-10' })
    ).rejects.toThrow('Record the 3 EMIs due since');
    expect(await amounts(loan.id)).toEqual(before);
    expect((await getLoanById(loan.id))?.interestRateAnnualBp).toBe(900);

    await payFirst(loan.id, 2);
    await expect(prepay(loan.id, '2026-04-20')).rejects.toThrow('Record the EMI due');
  });

  it('leaves the recorded months as they were once they are', async () => {
    const loan = await makeLoan();
    const before = await amounts(loan.id);
    await payFirst(loan.id, 3);
    await prepay(loan.id, '2026-04-20');
    const after = await amounts(loan.id);
    expect(after.slice(0, 3)).toEqual(before.slice(0, 3));
    expect(after[3][1]).toBeLessThan(before[3][1] as number);
  });

  it('does not count an EMI due on the day itself', async () => {
    const loan = await makeLoan();
    await expect(prepay(loan.id, '2026-02-05')).resolves.toMatchObject({ oldRemainingCount: 60 });
  });
});

describe('a rate change’s date', () => {
  it('starts the new rate with the first unpaid EMI due on or after it', async () => {
    const early = await makeLoan();
    const late = await makeLoan();
    await payFirst(late.id, 3);
    await applyRateChange(early.id, { newAnnualRateBp: 1100, effectiveDate: '2026-01-10' });
    await applyRateChange(late.id, { newAnnualRateBp: 1100, effectiveDate: '2026-04-10' });
    const [a, b] = [await getLoanSchedule(early.id), await getLoanSchedule(late.id)];
    expect(a[0].interestComponentMinor).toBe(550000);
    expect(b[0].interestComponentMinor).toBe(450000);
    expect(b[3].interestComponentMinor).toBe(Math.round((b[2].outstandingAfterMinor * 0.11) / 1200) * 100);
    const interest = (s: typeof a) => s.reduce((sum, p) => sum + p.interestComponentMinor, 0);
    expect(interest(b)).toBeLessThan(interest(a));
  });

  it.each(['keepEmi', 'keepTenure'] as const)(
    'keeps unpaid EMIs due before a date still to come at the old rate (%s)',
    async (mode) => {
      const year = new Date().getFullYear() + 2;
      const loan = await makeLoan(year);
      const before = await getLoanSchedule(loan.id);
      await applyRateChange(loan.id, { newAnnualRateBp: 1100, effectiveDate: `${year}-04-06`, mode });
      const after = await getLoanSchedule(loan.id);
      expect(after.slice(0, 3)).toEqual(before.slice(0, 3));
      expect(after.map((p) => p.installmentNumber)).toEqual(after.map((_, i) => i + 1));
      expect(after[3].interestComponentMinor).toBeGreaterThan(before[3].interestComponentMinor);
      expect(after[after.length - 1].outstandingAfterMinor).toBe(0);
      if (mode === 'keepTenure') expect(after).toHaveLength(60);
      expect((await getLoanById(loan.id))?.outstandingPrincipalMinor).toBe(60000000);
    }
  );
});

describe('the way on from the block', () => {
  it('records all of them in one go, then takes the prepayment', async () => {
    const loan = await makeLoan();
    const before = await amounts(loan.id);
    const ids = await payDueInstallments(loan.id, { accountId, categoryId, today: '2026-04-05' });
    expect(ids).toHaveLength(3);
    await prepay(loan.id, '2026-04-20');
    expect((await amounts(loan.id)).slice(0, 3)).toEqual(before.slice(0, 3));
  });

  it('leaves the EMIs after a new rate’s date for that rate', async () => {
    const loan = await makeLoan();
    // Today is well past May: only the two before 10 March are recorded at the old rate.
    await payDueInstallments(loan.id, { accountId, categoryId, today: '2026-03-05' });
    await applyRateChange(loan.id, { newAnnualRateBp: 1100, effectiveDate: '2026-03-10' });
    const s = await getLoanSchedule(loan.id);
    expect(s.map((p) => p.status).slice(0, 3)).toEqual(['paid', 'paid', 'pending']);
    expect(s[2].interestComponentMinor).toBe(Math.round((s[1].outstandingAfterMinor * 0.11) / 1200) * 100);
  });

  it('blocks again when a recorded EMI is undone', async () => {
    const loan = await makeLoan();
    const ids = await payDueInstallments(loan.id, { accountId, categoryId, today: '2026-04-05' });
    await undoInstallmentPayments(ids.slice(-1));
    await expect(
      applyRateChange(loan.id, { newAnnualRateBp: 1100, effectiveDate: '2026-04-06' })
    ).rejects.toThrow('Record the EMI due');
    // Dated on the EMI's own day, the new rate starts with it and nothing blocks.
    await applyRateChange(loan.id, { newAnnualRateBp: 1100, effectiveDate: '2026-04-05' });
    expect((await getLoanById(loan.id))?.interestRateAnnualBp).toBe(1100);
  });
});
