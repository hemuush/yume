import { openingToMinor } from '@/lib/cardOpening';

describe('a pasted opening balance', () => {
  it('is refused, not cut short, when it is not a whole number as typed', () => {
    // A decimal comma or stray text used to be read up to the first odd character: "12,50" saved ₹12.
    expect(openingToMinor('bank', '12,50')).toBeNaN();
    expect(openingToMinor('bank', '1.250.00')).toBeNaN();
    expect(openingToMinor('bank', '12.50')).toBe(1250);
  });
});
