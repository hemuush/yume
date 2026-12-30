import { heroSlices, monthBalance, takeSetAside, withoutSavings } from './heroSlices';
import { sharePct } from '@/lib/format';

const sum = (s: { spent: number; saved: number; free: number }) => s.spent + s.saved + s.free;

describe('heroSlices', () => {
  it('splits a normal month into spent, savings and free to use that add up to income', () => {
    // ₹1,80,000 in, ₹82,000 out, ₹97,000 to savings.
    const s = heroSlices(18000000, 8200000, 9700000);
    expect(s.hasIncome).toBe(true);
    expect(s.overMinor).toBe(0);
    expect(s.spent).toBeCloseTo(8200000 / 18000000);
    expect(s.saved).toBeCloseTo(9700000 / 18000000);
    expect(s.free).toBeCloseTo(100000 / 18000000);
    expect(sum(s)).toBeCloseTo(1);
  });

  it('fills the whole moon with spent when spending passes income, and says by how much', () => {
    expect(heroSlices(100000, 130000, 20000)).toEqual({
      spent: 1,
      saved: 0,
      free: 0,
      overMinor: 30000,
      hasIncome: true,
    });
  });

  it('treats spent exactly equal to income as fully spent, not over', () => {
    const s = heroSlices(100000, 100000, 0);
    expect(s.spent).toBe(1);
    expect(s.overMinor).toBe(0);
  });

  it('caps savings at what was left after spending, leaving no free slice', () => {
    const s = heroSlices(100000, 60000, 70000);
    expect(s.saved).toBeCloseTo(0.4);
    expect(s.free).toBe(0);
    expect(sum(s)).toBeCloseTo(1);
  });

  it('counts money taken out of savings as 0 to savings, all of what is left as free', () => {
    const s = heroSlices(100000, 30000, -50000);
    expect(s.saved).toBe(0);
    expect(s.free).toBeCloseTo(0.7);
    expect(sum(s)).toBeCloseTo(1);
  });

  it('gives bills still to pay their own slice out of what would be free', () => {
    // ₹1,000 in, ₹100 out, ₹300 to savings, ₹200 still to pay → ₹400 free after bills.
    const s = heroSlices(100000, 10000, 30000, 20000);
    expect(s.due).toBeCloseTo(0.2);
    expect(s.free).toBeCloseTo(0.4);
    expect(sum(s) + (s.due ?? 0)).toBeCloseTo(1);
  });

  it('never lets the due slice pass what was left, and omits it when nothing is due', () => {
    const s = heroSlices(100000, 10000, 30000, 900000);
    expect(s.due).toBeCloseTo(0.6);
    expect(s.free).toBe(0);
    expect(heroSlices(100000, 10000, 30000)).not.toHaveProperty('due');
  });

  it('shows nothing without income, even if there was spending', () => {
    expect(heroSlices(0, 5000, 0)).toEqual({ spent: 0, saved: 0, free: 0, overMinor: 0, hasIncome: false });
  });
});

describe('sharePct', () => {
  it('rounds to a whole percent', () => {
    expect(sharePct(0.536)).toBe('54%');
    expect(sharePct(1)).toBe('100%');
    expect(sharePct(0)).toBe('0%');
  });

  it('shows a real but tiny share as "<1%" rather than "0%"', () => {
    expect(sharePct(0.003)).toBe('<1%');
  });
});

describe('with savings hidden', () => {
  it('drops the savings arc and leaves free at its real share', () => {
    const s = withoutSavings(heroSlices(100000, 10000, 60000));
    expect(s.saved).toBe(0);
    expect(s.spent).toBeCloseTo(0.1);
    expect(s.free).toBeCloseTo(0.3);
  });
});

describe('takeSetAside', () => {
  it('takes goals and coming SIPs off what is free', () => {
    expect(takeSetAside(5_000_000, 3_000_000, 0)).toEqual({ surplusMinor: 2_000_000, olderMinor: 0 });
    expect(takeSetAside(1_000_000, 3_000_000, 0)).toEqual({ surplusMinor: -2_000_000, olderMinor: 0 });
  });

  it('lets older money cover what the month can’t, as far as it goes', () => {
    expect(takeSetAside(1_000_000, 3_000_000, 9_000_000)).toEqual({ surplusMinor: 0, olderMinor: 2_000_000 });
    expect(takeSetAside(-500_000, 3_000_000, 9_000_000)).toEqual({
      surplusMinor: -500_000,
      olderMinor: 3_000_000,
    });
    expect(takeSetAside(1_000_000, 3_000_000, 500_000).surplusMinor).toBe(-1_500_000);
  });

  it('lets bills have the month’s own money, so recording one does not change what is left after bills', () => {
    // ₹12,000 left, a ₹12,000 bill due, ₹20,000 kept for goals and plenty of older money: nothing is short.
    const before = takeSetAside(1_200_000, 2_000_000, 90_000_000, { dueMinor: 1_200_000 });
    expect(before).toEqual({ surplusMinor: 1_200_000, olderMinor: 2_000_000 });
    const after = takeSetAside(0, 2_000_000, 90_000_000);
    expect(after.surplusMinor).toBe(before.surplusMinor - 1_200_000);
    // The same with ₹30,000 already moved into savings, ₹18,000 of it older money.
    const moved = { savedMinor: 3_000_000, olderUsedMinor: 1_800_000 };
    expect(takeSetAside(0, 0, 90_000_000, { ...moved, dueMinor: 1_200_000 }).surplusMinor).toBe(1_200_000);
    expect(takeSetAside(0, 0, 90_000_000, moved)).toEqual({ surplusMinor: 0, olderMinor: 0 });
    // Older money the bill itself will need is not counted as covering savings: ₹50,000 of it, ₹19,100 spent,
    // ₹30,000 saved, and ₹12,000 due is the same before and after the bill is recorded.
    const tight = { savedMinor: 3_000_000, olderUsedMinor: 3_000_000 };
    const due =
      takeSetAside(-1_910_000, 0, 2_000_000, { ...tight, dueMinor: 1_200_000 }).surplusMinor - 1_200_000;
    expect(due).toBe(-3_110_000 - 3_000_000 + 1_890_000);
    // Without older money the bill still leaves the month short.
    expect(takeSetAside(1_200_000, 2_000_000, 0, { dueMinor: 1_200_000 }).surplusMinor).toBe(-800_000);
  });

  it('leaves less free, and calls a shortfall short rather than all overspent', () => {
    const slices = heroSlices(100, 40, 0, 0, 50);
    expect(slices.free).toBeCloseTo(0.1);
    const over = heroSlices(100, 120, 0, 0, 50);
    expect(monthBalance(-70, 0, over, true)).toMatchObject({ label: 'Short by', freeMinor: -70 });
    expect(monthBalance(-20, 0, over).label).toBe('Overspent by');
  });
});
