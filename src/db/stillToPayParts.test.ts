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
  const borrow = async (counterparty: string, principalMinor: number, startDate: string) =>
    (
      await createLoan({
        direction: 'borrowed',
        counterparty,
        principalMinor,
        interestRateAnnualBp: 0,
        tenureMonths: 12,
        startDate,
        linkedAccountId: bank.id,
      })
    ).id;
  const car = await borrow('Car', 12000000, '2026-04-30');
  const bike = await borrow('Bike', 1200000, '2026-07-20');
  const parts = await getStillToPayParts('2026-07-15');
  expect(Object.fromEntries(parts)).toEqual({
    [`loan-${car}`]: { count: 4, totalMinor: 4000000 },
    [`loan-${bike}`]: { count: 1, totalMinor: 100000 },
  });
  expect(await getStillToPayThisMonth('2026-07-15')).toBe(4100000);
});
