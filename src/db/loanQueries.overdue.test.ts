/** Loans' own count of late EMIs matches the rows Scheduled lists. */
import { createRealDataTestDb } from '@/test-support/realDataTestDb';
import { createLoan, getLoanProgress, listPendingLoanPayments } from './loans';
import { CREATE_TABLES_SQL } from './schema';
import { addDaysToIsoDate, toLocalIsoDate } from '@/lib/date';

const mockDb = createRealDataTestDb();
jest.mock('./client', () => ({ ...jest.requireActual('./client'), getDb: async () => mockDb }));
jest.mock('@/lib/notifications', () => ({ rebuildNotifications: async () => true }));

it('counts and totals the unpaid EMIs dated before today', async () => {
  await mockDb.execAsync(CREATE_TABLES_SQL);
  await createLoan({
    direction: 'borrowed',
    counterparty: 'Car loan',
    principalMinor: 40000000,
    interestRateAnnualBp: 850,
    tenureMonths: 60,
    startDate: addDaysToIsoDate(toLocalIsoDate(new Date()), -100),
  });
  const late = await listPendingLoanPayments(addDaysToIsoDate(toLocalIsoDate(new Date()), -1));
  expect(late.length).toBeGreaterThan(1);
  const [progress] = await getLoanProgress();
  expect(progress.overdueCount).toBe(late.length);
  expect(progress.overdueMinor).toBe(late.reduce((sum, p) => sum + p.emiAmountMinor, 0));
});
