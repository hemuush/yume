import { parseSearchQuery } from './searchQuery';

const TODAY = '2026-09-26';
const parse = (q: string) => parseSearchQuery(q, TODAY);

describe('parseSearchQuery', () => {
  it('keeps plain words as text', () => {
    expect(parse('zomato lunch')).toEqual({ date: null, words: [{ text: 'zomato' }, { text: 'lunch' }] });
    expect(parse('sep')).toEqual({ date: null, words: [{ text: 'sep' }] });
  });

  it('does not read a word that merely starts like a month as a date', () => {
    expect(parse('2 market').date).toBeNull();
    expect(parse('jane 5').date).toBeNull();
    expect(parse('24 september').date).toBe('2026-09-24');
    expect(parse('sept 24').date).toBe('2026-09-24');
  });

  it('reads a whole number as an amount that rounds to it, or shows it before its paise', () => {
    expect(parse('184').words).toEqual([{ text: '184', amountMinor: { min: 18350, max: 18499 } }]);
  });

  it('reads ₹ signs, commas and paise', () => {
    expect(parse('₹1,807').words[0].amountMinor).toEqual({ min: 180650, max: 180799 });
    expect(parse('1,05,500').words[0].amountMinor).toEqual({ min: 10549950, max: 10550099 });
    expect(parse('45.50').words[0].amountMinor).toEqual({ min: 4550, max: 4550 });
  });

  it('reads other currency signs the same way', () => {
    expect(parse('$1,807').words[0].amountMinor).toEqual({ min: 180650, max: 180799 });
    expect(parse('€45.50').words[0].amountMinor).toEqual({ min: 4550, max: 4550 });
    expect(parse('£184').words[0].amountMinor).toEqual({ min: 18350, max: 18499 });
  });

  it('does not treat other number-like words as amounts', () => {
    expect(parse('50%').words).toEqual([{ text: '50%' }]);
    expect(parse('1,2345').words).toEqual([{ text: '1,2345' }]);
  });

  it('reads a day in any common order, this year', () => {
    for (const q of ['24 sep', 'sep 24', '24 September', '24th sep', '24/9', '24-9']) {
      expect(parse(q)).toEqual({ date: '2026-09-24', words: [] });
    }
  });

  it('uses last year for a day still ahead this year', () => {
    expect(parse('25 dec').date).toBe('2025-12-25');
  });

  it('finds the last leap day when this year has no February 29', () => {
    expect(parseSearchQuery('29 feb', '2025-03-01').date).toBe('2024-02-29');
    expect(parseSearchQuery('29/2', '2025-01-01').date).toBe('2024-02-29');
    expect(parseSearchQuery('29/2', '2026-03-01').date).toBe('2024-02-29');
  });

  it('reads a day with its year, in any common order', () => {
    for (const q of [
      '24 sep 2025',
      '24th September 2025',
      'sep 24 2025',
      'sep 24, 2025',
      '24/9/2025',
      '24-09-25',
      '24-Sep-2025',
      '24.9.2025',
      '2025-09-24',
    ])
      expect(parse(q)).toEqual({ date: '2025-09-24', words: [] });
    expect(parse('shoes 24 sep 2025')).toEqual({ date: '2025-09-24', words: [{ text: 'shoes' }] });
    // A year still to come is taken as written: entries can be dated ahead.
    expect(parse('5 jan 2027').date).toBe('2027-01-05');
  });

  it('reads a month with its year as that whole month', () => {
    expect(parse('sep 2025')).toEqual({
      date: null,
      range: { from: '2025-09-01', to: '2025-09-30' },
      words: [],
    });
    expect(parse('shoes february 2024')).toMatchObject({
      range: { from: '2024-02-01', to: '2024-02-29' },
      words: [{ text: 'shoes' }],
    });
  });

  it('keeps a number that is no likely year as an amount', () => {
    expect(parse('24 sep 2000')).toEqual({
      date: '2026-09-24',
      words: [{ text: '2000', amountMinor: { min: 199950, max: 200099 } }],
    });
    expect(parse('sep 5000').range).toBeUndefined();
    expect(parse('31/2/2025').date).toBeNull();
  });

  it('ignores impossible dates', () => {
    expect(parse('31/2')).toEqual({ date: null, words: [{ text: '31/2' }] });
  });

  it('mixes a date, an amount and a word', () => {
    expect(parse('zomato 250 24 sep')).toEqual({
      date: '2026-09-24',
      words: [{ text: 'zomato' }, { text: '250', amountMinor: { min: 24950, max: 25099 } }],
    });
  });
});
