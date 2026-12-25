import type { Account, RecurringRule } from '@/types';
import {
  annualisedReturn,
  buildPortfolio,
  buildSeries,
  comingUp,
  monthlyEquivalent,
  monthlySipTotal,
  nextStep,
  seriesSince,
  sipsOf,
  undatedHoldings,
  xirr,
} from './portfolio';

const TODAY = '2026-10-24';
function inv(
  over: Partial<Account> & { id: string },
  investment: Partial<NonNullable<Account['investment']>> = {}
): Account {
  return {
    name: over.id,
    type: 'savings',
    currency: 'INR',
    openingBalanceMinor: 0,
    currentBalanceMinor: 0,
    creditLimitMinor: null,
    statementDay: null,
    dueDay: null,
    interestRateAnnualBp: null,
    archived: false,
    createdAt: '2025-01-01 10:00:00',
    investment: {
      investedMinor: 0,
      takenOutMinor: 0,
      gainMinor: null,
      valuedAt: null,
      lastValueMinor: null,
      kind: null,
      fundingAccountId: null,
      ...investment,
    },
    ...over,
  } as Account;
}
const bank = {
  id: 'bank',
  name: 'HDFC',
  type: 'bank',
  currency: 'INR',
  investment: undefined,
} as unknown as Account;

const fund = inv(
  { id: 'fund', name: 'Nifty 50', currentBalanceMinor: 438_000_00, openingBalanceMinor: 300_000_00 },
  { investedMinor: 400_000_00, gainMinor: 38_000_00, valuedAt: '2026-10-20', kind: 'mutual_fund' }
);
const gold = inv(
  { id: 'gold', name: 'Gold', currentBalanceMinor: 100_000_00, openingBalanceMinor: 100_000_00 },
  { investedMinor: 100_000_00, kind: 'gold' }
);

describe('buildPortfolio', () => {
  it('adds the holdings up, taking gain and return from the valued ones only', () => {
    const p = buildPortfolio([bank, fund, gold], 'INR', TODAY);
    expect(p.holdings.map((h) => h.id)).toEqual(['fund', 'gold']);
    expect(p.valueMinor).toBe(538_000_00);
    expect(p.investedMinor).toBe(500_000_00);
    expect(p.gainMinor).toBe(38_000_00);
    expect(p.returnPct).toBeCloseTo(9.5); // 38,000 on the 4,00,000 that has a value, not on all 5,00,000
    expect(p.unvaluedCount).toBe(1);
  });

  it('has no gain at all before any value update', () => {
    const p = buildPortfolio([gold], 'INR', TODAY);
    expect(p.gainMinor).toBeNull();
    expect(p.returnPct).toBeNull();
  });

  it('keeps other currencies and archived holdings out of the totals', () => {
    const usd = inv({ id: 'us', currency: 'USD', currentBalanceMinor: 999_00 });
    const old = inv({ id: 'old', archived: true, currentBalanceMinor: 5_00 });
    const p = buildPortfolio([fund, usd, old], 'INR', TODAY);
    expect(p.valueMinor).toBe(438_000_00);
    expect(p.otherCurrency.map((h) => h.id)).toEqual(['us']);
    expect(p.holdings.map((h) => h.id)).toEqual(['fund']);
  });

  it('flags a value that is more than 35 days old', () => {
    const stale = inv({ id: 's' }, { gainMinor: 0, valuedAt: '2026-08-01' });
    expect(buildPortfolio([stale], 'INR', TODAY).holdings[0]).toMatchObject({ stale: true, ageDays: 84 });
  });
});

const deposit = inv(
  {
    id: 'fd',
    name: 'Deposit',
    createdAt: '2026-04-24 10:00:00',
    openingBalanceMinor: 100_000_00,
    currentBalanceMinor: 100_000_00,
    interestRateAnnualBp: 700,
  },
  {
    investedMinor: 100_000_00,
    gainMinor: 0,
    valuedAt: '2026-04-24',
    lastValueMinor: 100_000_00,
    kind: 'fixed_deposit',
    maturityDate: '2027-04-24',
    investedSince: '2026-04-24',
  }
);

describe('estimates', () => {
  it('count only when asked for, in the worth, the gain and the return alike', () => {
    expect(buildPortfolio([deposit], 'INR', TODAY)).toMatchObject({
      valueMinor: 100_000_00,
      estimated: false,
    });
    const p = buildPortfolio([deposit, fund], 'INR', TODAY, { estimates: true });
    const [fd] = p.holdings;
    expect(p.estimated).toBe(true);
    expect(fd.estimate).not.toBeNull();
    expect(fd.gainMinor).toBe(fd.valueMinor - 100_000_00);
    expect(fd.returnPct).toBeCloseTo((fd.gainMinor! / 100_000_00) * 100);
    // What went in, less what came out, plus what was earned, is what it is worth.
    expect(p.investedMinor - p.takenOutMinor + p.gainMinor!).toBe(p.valueMinor);
  });
  it('spare a deposit from being due for a value, however old its last one is', () => {
    expect(buildPortfolio([deposit], 'INR', TODAY, { estimates: true }).holdings[0]).toMatchObject({
      stale: true,
      due: false,
    });
    expect(buildPortfolio([deposit], 'INR', TODAY).holdings[0].due).toBe(true);
  });
});

describe('xirr', () => {
  it('finds exactly 10% when 1,000 becomes 1,210 over two years', () => {
    const r = xirr([
      { date: '2025-01-01', amountMinor: -1000 },
      { date: '2027-01-01', amountMinor: 1210 },
    ]);
    expect(r).toBeCloseTo(0.1, 5);
  });
  it('handles money put in along the way', () => {
    // 1,000 now and 1,000 a year on, worth 2,310 two years in: 10% a year.
    const r = xirr([
      { date: '2025-01-01', amountMinor: -1000 },
      { date: '2026-01-01', amountMinor: -1000 },
      { date: '2027-01-01', amountMinor: 2310 },
    ]);
    expect(r).toBeCloseTo(0.1, 5);
  });
  it('is negative for a loss', () => {
    expect(
      xirr([
        { date: '2025-01-01', amountMinor: -1000 },
        { date: '2026-01-01', amountMinor: 900 },
      ])
    ).toBeCloseTo(-0.1, 5);
  });
  it('has nothing to solve without both money in and money out', () => {
    expect(xirr([{ date: '2025-01-01', amountMinor: -1000 }])).toBeNull();
    expect(
      xirr([
        { date: '2025-01-01', amountMinor: -1000 },
        { date: '2026-01-01', amountMinor: -50 },
      ])
    ).toBeNull();
  });
});

describe('annualisedReturn', () => {
  const portfolio = (accounts: Account[]) => buildPortfolio(accounts, 'INR', TODAY);
  it('is a yearly rate from the opening amount, the transfers in and today’s value', () => {
    const a = inv(
      {
        id: 'a',
        createdAt: '2025-10-24 09:00:00',
        openingBalanceMinor: 1000_00,
        currentBalanceMinor: 1100_00,
      },
      { investedMinor: 1000_00, gainMinor: 100_00, valuedAt: '2026-10-20', investedSince: '2025-10-24' }
    );
    const r = annualisedReturn(portfolio([a]), [], TODAY)!;
    expect(r.rate).toBeCloseTo(0.1, 3);
    expect(r.days).toBe(365);
  });
  it('counts a transfer in at its own date', () => {
    const a = inv(
      {
        id: 'a',
        createdAt: '2025-10-24 09:00:00',
        openingBalanceMinor: 1000_00,
        currentBalanceMinor: 2200_00,
      },
      { investedMinor: 2000_00, gainMinor: 200_00, valuedAt: '2026-10-20', investedSince: '2025-10-24' }
    );
    const r = annualisedReturn(
      portfolio([a]),
      [{ accountId: 'a', date: '2026-04-24', amountMinor: 1000_00 }],
      TODAY
    )!;
    expect(r.rate).toBeGreaterThan(0.1);
    expect(r.rate).toBeLessThan(0.3);
  });
  it('counts money from before Yume from when it went in, not from when the account was added', () => {
    const old = (investedSince: string | null) =>
      inv(
        {
          id: 'old',
          createdAt: '2026-06-24 09:00:00',
          openingBalanceMinor: 100_000_00,
          currentBalanceMinor: 142_000_00,
        },
        { investedMinor: 100_000_00, gainMinor: 42_000_00, valuedAt: '2026-10-20', investedSince }
      );
    // 42% over five years is about 7.3% a year; over the four months since it was added it would read 180%.
    expect(annualisedReturn(portfolio([old('2021-10-24')]), [], TODAY)!.rate).toBeCloseTo(0.0726, 3);
    // With no date there is no honest rate, and the holding is named so its date can be asked for.
    expect(annualisedReturn(portfolio([old(null)]), [], TODAY)).toBeNull();
    expect(undatedHoldings(portfolio([old(null)])).map((h) => h.id)).toEqual(['old']);
    expect(undatedHoldings(portfolio([old('2021-10-24')]))).toEqual([]);
  });
  it('waits for three months of history and for a value update', () => {
    const young = inv(
      {
        id: 'y',
        createdAt: '2026-09-24 09:00:00',
        openingBalanceMinor: 1000_00,
        currentBalanceMinor: 1100_00,
      },
      { gainMinor: 100_00, valuedAt: '2026-10-20', investedSince: '2026-09-24' }
    );
    expect(annualisedReturn(portfolio([young]), [], TODAY)).toBeNull();
    const unvalued = inv({
      id: 'u',
      createdAt: '2024-01-01 09:00:00',
      openingBalanceMinor: 1000_00,
      currentBalanceMinor: 1000_00,
    });
    expect(annualisedReturn(portfolio([unvalued]), [], TODAY)).toBeNull();
  });
});

describe('buildSeries', () => {
  it('handles unsorted history, same-day transfers, withdrawals and holdings opened later', () => {
    const accounts = [
      inv({ id: 'a', createdAt: '2026-01-01', openingBalanceMinor: 1000 }),
      inv({ id: 'b', createdAt: '2026-03-01', openingBalanceMinor: 500 }),
    ];
    const history = {
      flows: [
        { accountId: 'a', date: '2026-04-01', amountMinor: -100 },
        { accountId: 'b', date: '2026-03-01', amountMinor: 200 },
        { accountId: 'a', date: '2026-02-01', amountMinor: 100 },
        { accountId: 'a', date: '2027-01-01', amountMinor: 99999 },
        { accountId: 'other-currency', date: '2026-02-01', amountMinor: 99999 },
      ],
      valuations: [
        { accountId: 'b', date: '2026-03-01', valueMinor: 750 },
        { accountId: 'a', date: '2026-02-01', valueMinor: 1200 },
        { accountId: 'a', date: '2027-01-01', valueMinor: 99999 },
      ],
    };
    const original = JSON.stringify(history);
    expect(buildSeries(buildPortfolio(accounts, 'INR', '2026-05-01'), history, '2026-05-01')).toEqual([
      { date: '2026-02-01', valueMinor: 1200, putInMinor: 1100 },
      { date: '2026-03-01', valueMinor: 1950, putInMinor: 1800 },
      { date: '2026-05-01', valueMinor: 1850, putInMinor: 1700 },
    ]);
    expect(JSON.stringify(history)).toBe(original);
  });
  const a = inv({
    id: 'a',
    createdAt: '2026-01-01 00:00:00',
    openingBalanceMinor: 1000_00,
    currentBalanceMinor: 1500_00,
  });
  const p = buildPortfolio([a], 'INR', TODAY);
  const history = {
    flows: [
      { accountId: 'a', date: '2026-03-01', amountMinor: 200_00 },
      { accountId: 'a', date: '2026-08-01', amountMinor: 100_00 },
    ],
    valuations: [{ accountId: 'a', date: '2026-06-01', valueMinor: 1500_00 }],
  };
  it('puts a point at each value update and at today', () => {
    expect(buildSeries(p, history, TODAY).map((x) => x.date)).toEqual(['2026-06-01', TODAY]);
  });
  it('is the update’s value then what moved since, against what was put in', () => {
    const [first, last] = buildSeries(p, history, TODAY);
    expect(first).toMatchObject({ valueMinor: 1500_00, putInMinor: 1200_00 });
    expect(last).toMatchObject({ valueMinor: 1600_00, putInMinor: 1300_00 });
  });
  it('treats a holding with no update as worth what was put in', () => {
    const none = buildPortfolio(
      [
        inv({
          id: 'b',
          createdAt: '2026-01-01 00:00:00',
          openingBalanceMinor: 500_00,
          currentBalanceMinor: 500_00,
        }),
      ],
      'INR',
      TODAY
    );
    expect(buildSeries(none, { flows: [], valuations: [] }, TODAY)).toEqual([
      { date: TODAY, valueMinor: 500_00, putInMinor: 500_00 },
    ]);
  });
  it('grows a deposit between its update and today, ending at the worth on the page', () => {
    const p2 = buildPortfolio([deposit], 'INR', TODAY, { estimates: true });
    const series = buildSeries(
      p2,
      { flows: [], valuations: [{ accountId: 'fd', date: '2026-04-24', valueMinor: 100_000_00 }] },
      TODAY
    );
    expect(series[0].valueMinor).toBe(100_000_00);
    expect(series[series.length - 1].valueMinor).toBe(p2.valueMinor);
    expect(p2.valueMinor).toBeGreaterThan(103_000_00);
  });
});

describe('SIPs', () => {
  const rule = (over: Partial<RecurringRule>): RecurringRule =>
    ({
      id: 'r',
      type: 'transfer',
      accountId: 'bank',
      toAccountId: 'fund',
      categoryId: null,
      amountMinor: 10_000_00,
      note: '',
      paymentMode: null,
      frequency: 'monthly',
      intervalCount: 1,
      nextRunDate: '2026-11-05',
      endDate: null,
      active: true,
      ...over,
    }) as RecurringRule;
  const accounts = [bank, fund, gold];
  it('are recurring transfers into an investment from a plain account', () => {
    const sips = sipsOf(
      [
        rule({ id: 'sip' }),
        rule({ id: 'paused', active: false, toAccountId: 'gold' }),
        rule({ id: 'plain', toAccountId: 'cash' }),
        rule({ id: 'move', accountId: 'gold', toAccountId: 'fund' }),
        rule({ id: 'expense', type: 'expense' }),
      ],
      accounts
    );
    expect(sips.map((s) => s.rule.id)).toEqual(['sip', 'paused']);
    expect(sips[0]).toMatchObject({ holdingName: 'Nifty 50', fromName: 'HDFC', monthlyMinor: 10_000_00 });
  });
  it('turn weekly, yearly and every-other-month rules into a month', () => {
    expect(monthlyEquivalent(rule({ frequency: 'weekly', amountMinor: 1200 }))).toBe(5200);
    expect(monthlyEquivalent(rule({ frequency: 'yearly', amountMinor: 12000 }))).toBe(1000);
    expect(monthlyEquivalent(rule({ intervalCount: 2, amountMinor: 1000 }))).toBe(500);
  });
  it('add up the active ones in the default currency', () => {
    const usd = inv({ id: 'us', currency: 'USD' });
    const sips = sipsOf(
      [
        rule({ id: 'a' }),
        rule({ id: 'b', amountMinor: 2_000_00 }),
        rule({ id: 'c', active: false }),
        rule({ id: 'd', toAccountId: 'us' }),
      ],
      [...accounts, usd]
    );
    expect(monthlySipTotal(sips, [...accounts, usd], 'INR')).toBe(12_000_00);
  });

  it('come up by date with maturing deposits, paused ones last', () => {
    const p = buildPortfolio([fund, gold, deposit], 'INR', TODAY, { estimates: true });
    const sips = sipsOf(
      [
        rule({ id: 'late', nextRunDate: '2027-06-01' }),
        rule({ id: 'off', active: false, nextRunDate: '2026-11-01' }),
        rule({ id: 'soon' }),
      ],
      [bank, fund, gold]
    );
    const items = comingUp(p, sips, TODAY);
    expect(items.map((i) => i.key)).toEqual(['soon', 'matures-fd', 'late', 'off']);
    // A year at 7%, interest added each quarter.
    const maturing = items[1] as Extract<(typeof items)[number], { kind: 'maturity' }>;
    expect(maturing.amountMinor / 100_000_00).toBeCloseTo(1.0719, 3);
  });
});

describe('nextStep', () => {
  const dated = inv(
    { id: 'dated', openingBalanceMinor: 100, currentBalanceMinor: 110 },
    { investedMinor: 100, gainMinor: 10, valuedAt: '2026-10-20', investedSince: '2025-01-01' }
  );
  const step = (accounts: Account[]) => nextStep(buildPortfolio(accounts, 'INR', TODAY, { estimates: true }));
  it('asks for a missing or old value first, then for a start date, then for nothing', () => {
    const old = inv({ id: 'old' }, { gainMinor: 0, valuedAt: '2026-08-01' });
    expect(step([dated, old, gold])).toMatchObject({ kind: 'value', holding: { id: 'gold' } });
    expect(step([dated, old])).toMatchObject({ kind: 'value', holding: { id: 'old' } });
    expect(step([dated, fund])).toMatchObject({ kind: 'date', holding: { id: 'fund' } });
    expect(step([dated])).toBeNull();
  });
});

describe('seriesSince', () => {
  const point = (date: string) => ({ date, valueMinor: 1, putInMinor: 1 });
  it('starts at the last day of a shorter month, not some days into the next', () => {
    const series = ['2026-02-27', '2026-02-28', '2026-03-02', '2026-03-31'].map(point);
    // A month before 31 March is 28 February; the point before it leads the line in.
    expect(seriesSince(series, 1, '2026-03-31')).toEqual(series);
    expect(seriesSince(series, 1, '2026-04-15').map((p) => p.date)).toEqual(['2026-03-02', '2026-03-31']);
    expect(seriesSince(series, null, '2026-03-31')).toBe(series);
  });
});
