import { allocationImpact } from './allocationImpact';

const account = {
  balanceMinor: 5000000,
  reservedMinor: 0,
  follower: { id: 'f', name: 'Home', targetMinor: 3000000 },
};
it('caps a suggestion at the wish price and accounts for existing reservations only once', () => {
  expect(allocationImpact(account, 0, 0, 500000).protectedLimit).toBe(500000);
  expect(allocationImpact({ ...account, reservedMinor: 1500000 }, 100000, 500000, 1200000)).toMatchObject({
    before: 3500000,
    after: 3400000,
    protectedLimit: 1000000,
  });
});
it.each([1999999, 2000000, 2000001])('checks target boundary at %i paise', (delta) => {
  const result = allocationImpact(account, delta);
  expect(result.dropsBelow).toBe(delta > 2000000);
  expect(result.after + delta).toBe(account.balanceMinor);
});
it('covers a shortfall before increasing progress and respects the original wish amount', () => {
  const short = { ...account, reservedMinor: 5500000 };
  expect(allocationImpact(short, -500000, 600000)).toMatchObject({ maximum: 600000, after: 0 });
  expect(allocationImpact(short, -500001, 600000).after).toBe(1);
});
