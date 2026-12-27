/**
 * Upcoming lists one row per loan or rule; the header's total counts every payment owed. The row and the line under
 * the list account for the difference.
 */
import { createRealDataTestDb } from '@/test-support/realDataTestDb';

const mockDb = createRealDataTestDb();
jest.mock('@/db/client', () => ({ getDb: async () => mockDb }));

import { CREATE_TABLES_SQL } from '@/db/schema';
import { createAccount } from '@/db/ledger';
import { createLoan } from '@/db/loans';
import { getStillToPayParts, getStillToPayThisMonth } from '@/db/reports';

it('splits what is still to pay by loan, and the parts add up to the total', async () => {
  await mockDb.execAsync(CREATE_TABLES_SQL);
  const bank = await createAccount({ name: 'Bank', type: 'bank', currency: 'INR', openingBalanceMinor: 0 });
  const { id: loan } = await createLoan({
    direction: 'borrowed',
    counterparty: 'Car',
    principalMinor: 12000000,
    interestRateAnnualBp: 0,
    tenureMonths: 12,
    startDate: '2026-04-30',
    linkedAccountId: bank.id,
  });
  const parts = await getStillToPayParts('2026-07-15');
  expect(parts.get(`loan-${loan}`)).toEqual({ count: 4, totalMinor: 4000000 });
  expect(await getStillToPayThisMonth('2026-07-15')).toBe(4000000);
});
