/**
 * Sweep of money conversion across magnitudes (zero, one paisa, typical, crores) and every offered currency,
 * checking round-trip and formatting invariants, since every screen renders through formatMoney().
 */
import { toMinor, toMajor, formatMaskableMoney, formatMoney, formatMoneyDisplay } from './money';

const MAJOR_AMOUNTS = [
  0, 0.01, 0.5, 1, 9.99, 10, 99.5, 100, 999.99, 1000, 12345.67, 100000, 9999999.99, 10000000,
];
const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'AUD', 'CAD', 'SGD', 'JPY', 'NPR'];

describe('money conversion matrix — every amount × currency combination', () => {
  for (const amount of MAJOR_AMOUNTS) {
    it(`₹${amount}: toMinor/toMajor round-trips to the paisa`, () => {
      const minor = toMinor(amount);
      expect(toMajor(minor)).toBeCloseTo(amount, 2);
    });

    it(`₹${amount}: toMinor produces whole minor units, never a fraction of a paisa`, () => {
      expect(Number.isInteger(toMinor(amount))).toBe(true);
    });

    for (const currency of CURRENCIES) {
      it(`₹${amount} formatted as ${currency}: never throws, and preserves sign`, () => {
        const minor = toMinor(amount);
        const formatted = formatMoney(minor, currency);
        expect(typeof formatted).toBe('string');
        expect(formatted.length).toBeGreaterThan(0);
        if (amount > 0) expect(formatted).not.toMatch(/^-/);
      });
    }
  }

  it('negative amounts round-trip and format with a visible negative sign', () => {
    for (const amount of [-1, -100, -9999.99, -10000000]) {
      const minor = toMinor(amount);
      expect(toMajor(minor)).toBeCloseTo(amount, 2);
      const formatted = formatMoney(minor, 'INR');
      expect(formatted).toMatch(/-/);
    }
  });

  it('an unrecognized currency code falls back to a plain number instead of throwing', () => {
    expect(() => formatMoney(123456, 'NOT_A_CURRENCY')).not.toThrow();
    // Display is rounded to whole units everywhere (see formatMoney) — 1234.56 rounds to 1235.
    expect(formatMoney(123456, 'NOT_A_CURRENCY')).toBe('1235');
  });

  it('zero formats cleanly in every supported currency', () => {
    for (const currency of CURRENCIES) {
      expect(() => formatMoney(0, currency)).not.toThrow();
    }
  });

  it('sub-unit amounts (a few paise) round to whole-unit display, same as zero', () => {
    // A paisa is a real amount now (a typed ₹0.01 is stored); a total or average still shows it as "0", like an exact
    // zero. A recorded amount shows it through formatMoneyExact.
    expect(toMajor(1)).toBe(0.01);
    expect(formatMoney(1, 'INR')).toBe(formatMoney(0, 'INR'));
  });
});

describe('formatMoneyDisplay — the text a screen shows', () => {
  it('starts a negative amount with the true minus sign, in any currency, and leaves the rest alone', () => {
    for (const currency of CURRENCIES) {
      const shown = formatMoneyDisplay(-12_345_00, currency);
      expect(shown.startsWith('−')).toBe(true);
      expect(shown).not.toContain('-');
      expect(shown.slice(1)).toBe(formatMoney(12_345_00, currency));
    }
    expect(formatMoneyDisplay(12_345_00, 'INR')).toBe(formatMoney(12_345_00, 'INR'));
    // Less than half a unit prints as zero, never "−₹0".
    expect(formatMoneyDisplay(-20, 'INR')).toBe(formatMoney(0, 'INR'));
  });
});

describe('formatMaskableMoney', () => {
  it('writes a negative amount with the true minus sign, whole or with paise', () => {
    expect(formatMaskableMoney(-500_00, { currency: 'INR' })).toBe(formatMoneyDisplay(-500_00, 'INR'));
    const exact = formatMaskableMoney(-12_50, { currency: 'INR', exact: true });
    expect(exact.startsWith('−')).toBe(true);
    expect(exact).toContain('12.50');
  });
});
