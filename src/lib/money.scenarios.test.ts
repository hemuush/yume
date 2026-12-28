/**
 * What a screen shows of an amount: the true minus sign, and a few paise as zero. The conversion and formatting sweep
 * over every amount and currency is in money.matrix.test.ts.
 */
import { toMajor, formatMaskableMoney, formatMoney, formatMoneyDisplay } from './money';

const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'AUD', 'CAD', 'SGD', 'JPY', 'NPR'];

describe('formatMoney', () => {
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
