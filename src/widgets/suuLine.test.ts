import { suuLine } from './suuLine';
import { formatPctChange } from '@/lib/format';
import { savingsRateLabel } from '@/lib/savingsRate';

describe('suuLine', () => {
  it('asks for more data when there is no comparison yet', () => {
    expect(suuLine(0, null)).toBe('Log a few days and I’ll spot trends.');
  });

  it('says so when more was spent than came in, before anything else', () => {
    expect(suuLine(-12, 5)).toBe('Spending passed income this month.');
  });

  it('names a rise in spending even when much of the income is unspent', () => {
    expect(suuLine(71, 163)).toBe(`Spending up ${formatPctChange(163)}.`);
  });

  it('names the category that grew, when one did', () => {
    expect(suuLine(40, 30, 'Food & Dining')).toBe(
      `Spending up ${formatPctChange(30)}, mostly Food & Dining.`
    );
    expect(suuLine(40, 30, null)).not.toContain('mostly');
  });

  it('gives the unspent share only when spending did not also rise', () => {
    expect(suuLine(72, -3)).toBe(`${savingsRateLabel(72)} of income unspent.`);
    expect(suuLine(8, -2)).toBe('Spending is within income.');
    expect(suuLine(0, 0)).toBe('Spending is within income.');
  });

  it('does not call spending “within income” when no income has been logged', () => {
    expect(suuLine(null, -20)).toBe('No income logged this month yet.');
    expect(suuLine(null, 15)).toContain('Spending up');
  });

  describe('with some of the income hidden', () => {
    it('says nothing that leans on how much came in', () => {
      expect(suuLine(-400, -5, null, true, true)).toBe(`Spending down ${formatPctChange(5)} on last month.`);
      expect(suuLine(0, 0, null, true, true)).toBe('Spending is level with last month.');
      expect(suuLine(-400, 9, 'Food', true, true)).toContain('mostly Food');
    });
  });

  describe('with savings amounts hidden', () => {
    it('never names a saved or kept share', () => {
      for (const line of [suuLine(72, -3, null, true), suuLine(8, -2, null, true)]) {
        expect(line).not.toMatch(/sav|kept|keep|unspent|%/i);
      }
    });

    it('leaves the no-data, overspent and spend-up situations alone', () => {
      expect(suuLine(0, null, null, true)).toBe(suuLine(0, null));
      expect(suuLine(-12, 5, null, true)).toBe(suuLine(-12, 5));
      expect(suuLine(40, 9, 'Food', true)).toContain('mostly Food');
    });
  });
});
