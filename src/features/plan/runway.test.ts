import { buildRunway, transferFlow } from './runway';
import { buildDueItems } from './planOverview';
import type { PlanDueItem } from './planOverview';
import type { Account } from '@/types';

const item = (date: string, kind: PlanDueItem['kind'], amountMinor: number, title = kind): PlanDueItem => ({
  key: `${kind}-${date}-${title}`,
  title,
  kind,
  dueDate: date,
  amountMinor,
  route: '/recurring',
});

const account = (over: Partial<Account>): Account => ({
  id: 'a',
  name: 'A',
  type: 'bank',
  currency: 'INR',
  openingBalanceMinor: 0,
  currentBalanceMinor: 0,
  creditLimitMinor: null,
  statementDay: null,
  dueDay: null,
  interestRateAnnualBp: null,
  archived: false,
  createdAt: '2026-01-01',
  ...over,
});

describe('buildRunway', () => {
  it('adds up what leaves and what arrives, day by day', () => {
    const r = buildRunway(
      [
        item('2026-10-10', 'emi', 30000),
        item('2026-10-12', 'income', 20000),
        item('2026-10-12', 'bill', 5000),
        item('2026-10-13', 'transfer', 99999),
      ],
      '2026-10-09',
      5
    );
    expect(r.days.map((d) => d.date)).toEqual([
      '2026-10-09',
      '2026-10-10',
      '2026-10-11',
      '2026-10-12',
      '2026-10-13',
    ]);
    expect(r.days.map((d) => d.outMinor)).toEqual([0, 30000, 0, 5000, 0]);
    expect(r.days.map((d) => d.inMinor)).toEqual([0, 0, 0, 20000, 0]);
  });

  it('counts anything overdue on today, and nothing past the window', () => {
    const r = buildRunway(
      [item('2026-10-01', 'bill', 4000), item('2026-10-11', 'bill', 9000)],
      '2026-10-09',
      2
    );
    expect(r.days[0].items).toHaveLength(1);
    expect(r.days[0].outMinor).toBe(4000);
    expect(r.days[1].items).toEqual([]);
  });
});

describe('transferFlow', () => {
  const accounts = new Map(
    [
      account({ id: 'sbi' }),
      account({ id: 'hdfc' }),
      account({ id: 'cash', type: 'cash' }),
      account({ id: 'sav', type: 'savings' }),
      account({
        id: 'groww',
        type: 'savings',
        investment: { investedMinor: 0, takenOutMinor: 0, gainMinor: null, valuedAt: null } as never,
      }),
      account({ id: 'card', type: 'credit_card', statementDay: 5, dueDay: 25 }),
      account({ id: 'card2', type: 'credit_card' }),
      account({ id: 'usd', currency: 'USD' }),
    ].map((a) => [a.id, a])
  );
  const flow = (from: string, to: string | null) =>
    transferFlow({ accountId: from, toAccountId: to }, accounts, 'INR');
  it('a SIP or a move to savings leaves your spending accounts', () => {
    expect(flow('sbi', 'groww')).toBe('out');
    expect(flow('sbi', 'sav')).toBe('out');
  });
  it('a withdrawal or a sweep from savings comes back in', () => {
    expect(flow('groww', 'sbi')).toBe('in');
    expect(flow('sav', 'cash')).toBe('in');
  });
  it('moves that change nothing you can spend are ignored', () => {
    expect(flow('sbi', 'hdfc')).toBeNull();
    expect(flow('sbi', 'cash')).toBeNull();
    expect(flow('sav', 'groww')).toBeNull();
  });
  it('leaves a tracked card to its own bill, counts paying an untracked one; other currencies still leave', () => {
    expect(flow('sbi', 'card')).toBeNull();
    expect(flow('sbi', 'card2')).toBe('out');
    expect(flow('card', 'sbi')).toBeNull();
    expect(flow('sbi', 'usd')).toBe('out');
    expect(flow('sbi', null)).toBeNull();
    expect(flow('sbi', 'missing')).toBeNull();
  });
});

describe('scheduled transfers in the runway and Upcoming', () => {
  const sip = {
    id: 'sip',
    type: 'transfer' as const,
    active: true,
    nextRunDate: '2026-11-01',
    amountMinor: 500000,
    label: 'SIP · Groww',
    transfer: { flow: 'out' as const, sub: 'From SBI', invest: true },
  };
  const sweep = {
    ...sip,
    id: 'sweep',
    label: 'HDFC Savings → SBI',
    amountMinor: 200000,
    transfer: { flow: 'in' as const, sub: 'Coming back from HDFC Savings', invest: false },
  };
  const plain = { ...sip, id: 'plain', transfer: undefined };
  const items = buildDueItems([], [sip, sweep, plain]);
  it('counts a SIP as money out and a sweep as money in, on the day they are due', () => {
    const runway = buildRunway(items, '2026-11-01', 3);
    expect(runway.days[0].outMinor).toBe(500000);
    expect(runway.days[0].inMinor).toBe(200000);
  });
  it('ignores a transfer that moves no spendable money', () => {
    expect(buildRunway(buildDueItems([], [plain]), '2026-11-01', 3).days[0].items).toEqual([]);
  });
});

it('lists a run typed in already without counting it as due', () => {
  const items = buildDueItems(
    [],
    [
      {
        id: 'rent',
        type: 'expense',
        active: true,
        nextRunDate: '2026-03-05',
        amountMinor: 800_000,
        label: 'Rent',
        handEntered: true,
      },
    ],
    []
  );
  const [first] = buildRunway(items, '2026-03-06', 30).days;
  expect(first.items).toHaveLength(1);
  expect(first.items[0].typed).toBe(true);
  expect(first.outMinor).toBe(0);
});
