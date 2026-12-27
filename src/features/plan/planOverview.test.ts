import { addDaysToIsoDate } from '@/lib/date';
import { buildRunway } from './runway';
import {
  dueTone,
  buildLoansSummary,
  buildDueItems,
  PlanLoanInput,
  PlanLoanProgressInput,
  PlanRuleInput,
} from './planOverview';

const loan = (over: Partial<PlanLoanInput> & { id: string }): PlanLoanInput => ({
  counterparty: over.id,
  direction: 'borrowed',
  status: 'active',
  ...over,
});
const prog = (over: Partial<PlanLoanProgressInput> & { loanId: string }): PlanLoanProgressInput => ({
  nextDueDate: null,
  nextEmiMinor: null,
  ...over,
});

describe('buildLoansSummary', () => {
  it('leaves closed loans out, but keeps a defaulted one', () => {
    const s = buildLoansSummary(
      [loan({ id: 'done', status: 'closed' }), loan({ id: 'late', status: 'defaulted' })],
      []
    );
    expect(s.rows.map((r) => r.id)).toEqual(['late']);
  });

  it('lists borrowed loans soonest EMI first, then money lent', () => {
    const s = buildLoansSummary(
      [
        loan({ id: 'lent', direction: 'lent' }),
        loan({ id: 'later' }),
        loan({ id: 'sooner' }),
        loan({ id: 'none' }),
      ],
      [
        prog({ loanId: 'later', nextDueDate: '2026-10-10', nextEmiMinor: 940000 }),
        prog({ loanId: 'sooner', nextDueDate: '2026-10-05', nextEmiMinor: 2400000 }),
      ]
    );
    expect(s.rows.map((r) => r.id)).toEqual(['sooner', 'later', 'none', 'lent']);
    expect(s.rows[0]).toMatchObject({ nextEmiMinor: 2400000 });
  });
});

const rule = (over: Partial<PlanRuleInput> & { id: string }): PlanRuleInput => ({
  type: 'expense',
  active: true,
  nextRunDate: '2026-10-01',
  amountMinor: 45000,
  label: over.id,
  ...over,
});

describe('buildDueItems', () => {
  it.each([
    ['2026-02-28', 31, 1, '2026-03-31'],
    ['2028-02-29', 31, 1, '2028-03-31'],
    ['2026-02-28', 30, 1, '2026-03-30'],
    ['2026-02-28', 29, 1, '2026-03-29'],
    ['2026-02-28', 31, 2, '2026-04-30'],
  ])(
    'preserves the stored anchor after %s (day %s, interval %s)',
    (nextRunDate, anchorDay, intervalCount, expected) => {
      const items = buildDueItems(
        [],
        [rule({ id: 'anchored', nextRunDate, anchorDay, intervalCount, frequency: 'monthly' })],
        [],
        expected
      );
      expect(items.map((i) => i.dueDate)).toEqual([nextRunDate, expected]);
    }
  );

  it('does not count a day-31 bill twice when it is clamped to February', () => {
    const items = buildDueItems(
      [],
      [
        rule({
          id: 'rent',
          nextRunDate: '2026-02-28',
          anchorDay: 31,
          frequency: 'monthly',
          amountMinor: 10000,
        }),
      ],
      [],
      '2026-03-29'
    );
    expect(items.map((i) => i.dueDate)).toEqual(['2026-02-28']);
    const { days } = buildRunway(items, '2026-02-28', 30);
    expect(days.reduce((sum, day) => sum + day.outMinor, 0)).toBe(10000);
  });
  const rows = buildLoansSummary(
    [loan({ id: 'house' }), loan({ id: 'lentOut', direction: 'lent' })],
    [
      prog({ loanId: 'house', nextDueDate: '2026-10-05', nextEmiMinor: 2400000 }),
      prog({ loanId: 'lentOut', nextDueDate: '2026-10-02', nextEmiMinor: 50000 }),
    ]
  ).rows;
  const items = buildDueItems(rows, [
    rule({ id: 'youtube', nextRunDate: '2026-10-01' }),
    rule({ id: 'salary', type: 'income', nextRunDate: '2026-10-01', amountMinor: 18000000 }),
    rule({ id: 'sip', type: 'transfer', nextRunDate: '2026-10-03', amountMinor: 500000 }),
    rule({ id: 'paused', active: false, nextRunDate: '2026-09-28' }),
    rule({ id: 'farAway', nextRunDate: '2026-12-01', amountMinor: 100000 }),
  ]);

  it('merges EMIs and active rules, soonest first, leaving out lent loans and paused rules', () => {
    expect(items.map((i) => [i.key, i.kind])).toEqual([
      ['rule-youtube', 'bill'],
      ['rule-salary', 'income'],
      ['rule-sip', 'transfer'],
      ['loan-house', 'emi'],
      ['rule-farAway', 'bill'],
    ]);
  });

  it('lists every run of a weekly bill in the window, not only the next one, and stops at its end date', () => {
    const weekly = buildDueItems(
      [],
      [
        rule({
          id: 'milk',
          nextRunDate: '2026-10-01',
          amountMinor: 50000,
          frequency: 'weekly',
          intervalCount: 1,
        }),
        rule({
          id: 'gym',
          nextRunDate: '2026-10-02',
          amountMinor: 10000,
          frequency: 'daily',
          intervalCount: 2,
          endDate: '2026-10-06',
        }),
      ],
      [],
      '2026-10-14'
    );
    expect(weekly.filter((i) => i.key.startsWith('rule-milk')).map((i) => i.dueDate)).toEqual([
      '2026-10-01',
      '2026-10-08',
    ]);
    expect(weekly.filter((i) => i.key.startsWith('rule-gym')).map((i) => i.dueDate)).toEqual([
      '2026-10-02',
      '2026-10-04',
      '2026-10-06',
    ]);
  });

  it('tones a Coming up row like Home: red when late or due today, amber for an EMI or card bill within 3 days', () => {
    const today = '2026-09-26';
    const item = (kind: 'emi' | 'bill' | 'income' | 'transfer', inDays: number, key = 'rule-x') => ({
      key,
      title: key,
      kind,
      dueDate: addDaysToIsoDate(today, inDays),
      amountMinor: 100,
      route: '/recurring' as const,
    });
    expect(dueTone(item('bill', -2), today)).toBe('urgent');
    expect(dueTone(item('emi', 0), today)).toBe('urgent');
    expect(dueTone(item('emi', 3, 'loan-a'), today)).toBe('soon');
    expect(dueTone(item('bill', 2, 'card-visa'), today)).toBe('soon');
    // An ordinary subscription is not amber, and nothing past 3 days is.
    expect(dueTone(item('bill', 2), today)).toBeNull();
    expect(dueTone(item('emi', 4, 'loan-a'), today)).toBeNull();
    // Money coming in or moving between your own accounts is never urgent.
    expect(dueTone(item('income', -1), today)).toBeNull();
    expect(dueTone(item('transfer', 0), today)).toBeNull();
  });
});

it('includes all unpaid EMIs and permits payment only for the first', () => {
  const rows = buildLoansSummary(
    [
      {
        id: 'l1',
        counterparty: 'Bank',
        direction: 'borrowed',
        status: 'active',
      },
    ],
    [{ loanId: 'l1', nextDueDate: '2026-11-01', nextEmiMinor: 100000 }]
  ).rows;
  const items = buildDueItems(rows, [], [], '2026-12-04', [
    { id: 'nov', loanId: 'l1', dueDate: '2026-11-01', emiAmountMinor: 100000 },
    { id: 'dec', loanId: 'l1', dueDate: '2026-12-01', emiAmountMinor: 100000 },
  ]);
  expect(items.map((i) => i.dueDate)).toEqual(['2026-11-01', '2026-12-01']);
  expect(items.map((i) => i.nextInstallment)).toEqual([true, false]);
  expect(new Set(items.map((i) => i.key)).size).toBe(2);
});
