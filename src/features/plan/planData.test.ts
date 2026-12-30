/** The Plan page's figures from what was read: the window's payments, privacy and shortfalls. */
import type { Account, Category, RecurringRule } from '@/types';
import { buildPlanData, planWindow, type PlanInput } from './planData';

const TODAY = '2026-11-14';
const account = (over: Partial<Account>): Account => ({
  id: 'bank',
  name: 'Bank',
  type: 'bank',
  currency: 'INR',
  openingBalanceMinor: 0,
  currentBalanceMinor: 1_000_000,
  creditLimitMinor: null,
  statementDay: null,
  dueDay: null,
  interestRateAnnualBp: null,
  archived: false,
  createdAt: '2026-01-01',
  ...over,
});
const category = (over: Partial<Category>) =>
  ({
    id: 'food',
    name: 'Food',
    kind: 'expense',
    parentId: null,
    isSensitive: false,
    isSystem: false,
    ...over,
  }) as Category;
const rule = (over: Partial<RecurringRule>) =>
  ({
    id: 'r1',
    type: 'expense',
    accountId: 'bank',
    toAccountId: null,
    categoryId: 'rent',
    amountMinor: 1_800_000,
    note: 'Rent',
    frequency: 'monthly',
    intervalCount: 1,
    anchorDay: null,
    nextRunDate: '2026-11-17',
    nextAmountMinor: null,
    scheduledDate: null,
    endDate: null,
    active: true,
    ...over,
  }) as RecurringRule;

const input = (over: Partial<PlanInput> = {}): PlanInput => ({
  hideAmounts: false,
  rules: [rule({})],
  loans: [],
  progress: [],
  categories: [category({}), category({ id: 'rent', name: 'Rent' })],
  accounts: [account({})],
  cardCycles: [],
  currency: 'INR',
  loanPayments: [],
  today: TODAY,
  ...over,
});

const due = (data: ReturnType<typeof buildPlanData>) =>
  data.schedule.days.flatMap((day) => day.items.map((item) => [item.title, item.amountMinor]));

describe('buildPlanData', () => {
  it('lists the rent due in the window', () => {
    const data = buildPlanData(input());
    expect(due(data)).toEqual([['Rent', 1_800_000]]);
    expect(data.today).toBe(TODAY);
  });

  it('opens an entry in another currency from its alert, without adding it to the schedule', () => {
    const dollars = rule({ id: 'usd', accountId: 'usd-card', note: 'Storage', postingMode: 'confirm' });
    const data = buildPlanData(
      input({
        rules: [rule({}), dollars],
        accounts: [account({}), account({ id: 'usd-card', name: 'Dollar card', currency: 'USD' })],
      })
    );
    expect(data.ruleDetails.map((r) => r.id)).toEqual(['r1', 'usd']);
    expect(due(data)).toEqual([['Rent', 1_800_000]]);
  });

  it('says where an investment comes from, starting like the other transfer lines', () => {
    const data = buildPlanData(
      input({
        accounts: [
          account({}),
          account({
            id: 'fund',
            name: 'Groww',
            investment: { kind: 'mutual_fund' },
          } as unknown as Partial<Account>),
        ],
        rules: [rule({ type: 'transfer', toAccountId: 'fund', categoryId: null })],
      })
    );
    const [item] = data.schedule.days.flatMap((day) => day.items);
    expect(item.transfer).toMatchObject({ flow: 'out', sub: 'From Bank' });
  });

  it('leaves a rule outside the window out of what is due', () => {
    const data = buildPlanData(input({ rules: [rule({ nextRunDate: '2026-12-20' })] }));
    expect(due(data)).toEqual([]);
  });

  it('adds nothing in another currency', () => {
    const data = buildPlanData(
      input({
        accounts: [account({}), account({ id: 'usd', currency: 'USD', currentBalanceMinor: 9_999_999 })],
        rules: [rule({ accountId: 'usd' })],
      })
    );
    expect(due(data)).toEqual([]);
  });

  it('keeps savings balances out of the payment sheet while amounts are hidden', () => {
    const accounts = [account({}), account({ id: 'pot', type: 'savings', currentBalanceMinor: 5_000_000 })];
    expect(buildPlanData(input({ accounts })).balances.pot).toBe(5_000_000);
    expect(buildPlanData(input({ accounts, hideAmounts: true })).balances).not.toHaveProperty('pot');
  });
});

describe('planWindow', () => {
  it('is today and the last day of the window', () => {
    expect(planWindow(new Date(2026, 10, 14))).toEqual({ today: '2026-11-14', until: '2026-12-13' });
  });
});

describe('per-account shortfalls', () => {
  const bank = account({ name: 'HDFC', currentBalanceMinor: 300000 });
  const other = account({ id: 'other', name: 'SBI', currentBalanceMinor: 4500000 });
  const rent = rule({ amountMinor: 1200000 });
  const gaps = (over: Partial<PlanInput> = {}) =>
    buildPlanData(input({ accounts: [bank, other], rules: [rent], ...over })).shortfalls;
  it('finds the first deficit even when combined funds suffice and stops showing it once covered', () => {
    expect(gaps()).toEqual([
      expect.objectContaining({ name: 'HDFC', amountMinor: 900000, date: '2026-11-17', canTransfer: true }),
    ]);
    expect(gaps({ accounts: [{ ...bank, currentBalanceMinor: 1200000 }, other] })).toEqual([]);
    expect(gaps({ hideAmounts: true })).toEqual([]);
  });
  it('counts a transfer on both accounts, with same-day income and an override only once', () => {
    const move = rule({
      id: 'move',
      accountId: 'other',
      toAccountId: 'bank',
      type: 'transfer',
      amountMinor: 4500000,
      nextAmountMinor: 900000,
    });
    expect(gaps({ rules: [rent, move] })).toEqual([]);
    expect(
      gaps({ rules: [rent, move, rule({ id: 'b', accountId: 'other', amountMinor: 3700000 })] })
    ).toMatchObject([{ accountId: 'other', amountMinor: 100000 }]);
    expect(gaps({ rules: [rent, rule({ id: 'pay', type: 'income', amountMinor: 900000 })] })).toEqual([]);
  });
  it('counts distinct same-day bills once each and reports one gap per account', () => {
    const second = rule({ id: 'second', amountMinor: 1200000 });
    const third = rule({ id: 'third', accountId: 'other', amountMinor: 4600000 });
    expect(gaps({ rules: [rent, rent, second, third] })).toMatchObject([
      { accountId: 'bank', amountMinor: 2100000 },
      { accountId: 'other', amountMinor: 100000 },
    ]);
  });
  it('projects repeated payments and excludes late income, paused rules and dates beyond the window', () => {
    expect(
      gaps({ rules: [rule({ frequency: 'weekly', amountMinor: 200000, nextAmountMinor: 100000 })] })
    ).toMatchObject([{ date: '2026-12-01', amountMinor: 200000 }]);
    expect(
      gaps({
        rules: [rent, rule({ id: 'pay', type: 'income', nextRunDate: '2026-11-13', endDate: '2026-11-13' })],
      })
    ).toMatchObject([{ amountMinor: 900000 }]);
    expect(
      gaps({ rules: [rule({ active: false }), rule({ id: 'later', nextRunDate: '2026-12-14' })] })
    ).toEqual([]);
  });
  it('does not guess a paying bank for a card, savings, archived or foreign account', () => {
    for (const change of [
      { type: 'credit_card' as const },
      { type: 'savings' as const },
      { archived: true },
      { currency: 'USD' },
    ]) {
      expect(gaps({ accounts: [{ ...bank, ...change }, other] })).toEqual([]);
    }
  });
  it('attributes overdue EMIs only to the linked account', () => {
    const loanPayments = [
      { id: 'p', loanId: 'l', dueDate: '2026-11-12', emiAmountMinor: 1200000, status: 'overdue' },
    ] as PlanInput['loanPayments'];
    const loans = [
      {
        id: 'l',
        direction: 'borrowed',
        status: 'active',
        linkedAccountId: 'bank',
        counterparty: 'Lender',
        principalMinor: 1500000,
        outstandingPrincipalMinor: 1200000,
      },
    ] as PlanInput['loans'];
    const payment = loanPayments[0];
    const mixed: PlanInput['loanPayments'] = [
      payment,
      payment,
      { ...payment, id: 'paid', status: 'paid' },
      { ...payment, id: 'early', status: 'prepaid' },
    ];
    expect(gaps({ loans, loanPayments: mixed, rules: [] })).toMatchObject([
      { accountId: 'bank', amountMinor: 900000 },
    ]);
    expect(gaps({ loans, loanPayments, rules: [] })).toMatchObject([
      { accountId: 'bank', amountMinor: 900000, date: TODAY },
    ]);
    expect(gaps({ loans: [{ ...loans[0], linkedAccountId: null }], loanPayments, rules: [] })).toEqual([]);
  });
});
