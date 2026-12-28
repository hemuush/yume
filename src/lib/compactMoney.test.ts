import { compactMoney } from './compactMoney';

const inr = (major: number) => compactMoney(major * 100, 'INR').replace('₹', '');

it('counts rupees in thousands, lakhs and crores', () => {
  expect([850, 4_500, 61_000, 99_600, 120_000, 9_900_000].map(inr)).toEqual([
    '850',
    '4.5k',
    '61k',
    '1L',
    '1.2L',
    '99L',
  ]);
  expect([9_996_000, 12_000_000, 250_000_000].map(inr)).toEqual(['1Cr', '1.2Cr', '25Cr']);
  expect(compactMoney(-12_000_000_00, 'INR')).toBe('−₹1.2Cr');
  expect(compactMoney(120_000_00, 'NPR')).toMatch(/1\.2L$/);
});

it('counts other currencies in thousands and millions, never lakhs', () => {
  expect(compactMoney(120_000_00, 'USD')).toMatch(/\$120k$/);
  expect(compactMoney(999_600_00, 'USD')).toMatch(/\$1M$/);
  expect(compactMoney(1_200_000_00, 'EUR')).toBe('€1.2M');
});

it('never puts a minus on a figure that rounds to nothing', () => {
  expect([-1, -49, 0].map((n) => compactMoney(n, 'INR'))).toEqual(['₹0', '₹0', '₹0']);
  expect(compactMoney(-51, 'INR')).toBe('−₹1');
});

it('uses the default currency when none is given', () => {
  expect(compactMoney(12_000_000)).toBe('₹1.2L');
});
