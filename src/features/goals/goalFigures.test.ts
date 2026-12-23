/** What a goal still needs this month, where its usual month leads, and how the screen groups goals. Made-up figures. */
import type { SavingsGoal } from '@/types';
import { goalBoard, goalFigures, goalLanding, lateText, shortAccounts } from './goalFigures';

const TODAY = '2026-12-23';
const goal = (over: Partial<SavingsGoal> = {}): SavingsGoal => ({
  id: 'g1',
  name: 'Trip',
  targetAmountMinor: 4_500_000,
  currentAmountMinor: 1_800_000,
  targetDate: '2027-03-20',
  linkedAccountId: null,
  tracksAccount: false,
  noteToSelf: null,
  letterRevealed: false,
  archived: false,
  createdAt: '2026-08-01 06:00:00',
  ...over,
});

describe('this month’s part', () => {
  it('is what was left on the 1st over the months to the date, this one and the last included', () => {
    // 27,000 left and 3,000 already in: 30,000 over December to March.
    const f = goalFigures(goal(), { monthMinor: 300_000, recentMinor: 1_000_000 }, TODAY);
    expect(f.shareMinor).toBe(750_000);
    expect(f.toAddMinor).toBe(450_000);
  });
  it('stays the same as money goes in, until nothing is left to add', () => {
    const paid = goal({ currentAmountMinor: 1_800_000 + 450_000 });
    const f = goalFigures(paid, { monthMinor: 750_000, recentMinor: 1_450_000 }, TODAY);
    expect(f.shareMinor).toBe(750_000);
    expect(f.toAddMinor).toBe(0);
  });
  it('does not count the month of a date on its 1st', () => {
    const f = goalFigures(goal({ targetDate: '2027-03-01' }), undefined, TODAY);
    expect(f.shareMinor).toBe(900_000);
  });
  it('never asks for more than is left, and asks nothing with no date, past the date or once reached', () => {
    const none = { shareMinor: 0, toAddMinor: 0 };
    expect(goalFigures(goal({ targetDate: null }), undefined, TODAY)).toMatchObject(none);
    expect(goalFigures(goal({ targetDate: '2026-11-30' }), undefined, TODAY)).toMatchObject({
      ...none,
      overdue: true,
      late: true,
    });
    expect(goalFigures(goal({ currentAmountMinor: 4_500_000 }), undefined, TODAY)).toMatchObject({
      ...none,
      done: true,
      late: false,
      landing: null,
    });
    const last = goalFigures(goal({ targetDate: '2026-12-31' }), undefined, TODAY);
    expect(last.toAddMinor).toBe(last.leftMinor);
  });
  it('asks again for money taken out this month', () => {
    const f = goalFigures(goal(), { monthMinor: -300_000, recentMinor: 0 }, TODAY);
    expect(f.shareMinor).toBe(600_000);
    expect(f.toAddMinor).toBe(600_000);
  });
});

describe('the usual month', () => {
  it('is the last three months over three, or over the months a newer goal has had', () => {
    const flow = { monthMinor: 0, recentMinor: 900_000 };
    expect(goalFigures(goal(), flow, TODAY).usualMinor).toBe(300_000);
    expect(goalFigures(goal({ createdAt: '2026-12-10 06:00:00' }), flow, TODAY).usualMinor).toBe(900_000);
  });
  it('names the month it leads to and how late that is', () => {
    const f = goalFigures(goal(), { monthMinor: 300_000, recentMinor: 900_000 }, TODAY);
    expect(f.landing).toEqual({ month: '2027-09-01', lateMonths: 6 });
    expect(f.late).toBe(true);
    expect(lateText(f.landing)).toBe('6 months late');
  });
  it('claims nothing when nothing went in lately', () => {
    const f = goalFigures(goal(), undefined, TODAY);
    expect(f).toMatchObject({ usualMinor: 0, landing: null, late: false });
    expect(lateText(f.landing)).toBe('');
  });
  it('counts this month’s usual amount when it has not gone in yet', () => {
    expect(goalLanding(goal(), 900_000, 0, TODAY)).toEqual({ month: '2027-02-01', lateMonths: -1 });
    expect(goalLanding(goal(), 900_000, 900_000, TODAY)).toEqual({ month: '2027-03-01', lateMonths: 0 });
    expect(goalLanding(goal(), 2_700_000, 0, TODAY)?.month).toBe('2026-12-01');
    expect(goalLanding(goal(), 1, 0, TODAY)).toBeNull();
  });
});

it('puts goals that need money first, by date, and reached ones apart', () => {
  const list = [
    goal({ id: 'none', targetDate: null }),
    goal({ id: 'done', currentAmountMinor: 5_000_000 }),
    goal({ id: 'far', targetDate: '2028-01-01' }),
    goal({ id: 'paid' }),
    goal({ id: 'near' }),
    goal({ id: 'passed', targetDate: '2026-01-31' }),
  ];
  const flows = new Map([['paid', { monthMinor: 900_000, recentMinor: 2_700_000 }]]);
  const board = goalBoard(list, flows, TODAY);
  expect(board.needs.map((g) => g.id)).toEqual(['passed', 'near', 'far']);
  expect(board.rest.map((g) => g.id)).toEqual(['paid', 'none']);
  expect(board.reached.map((g) => g.id)).toEqual(['done']);
  expect(board.totals.goalCount).toBe(6);
  // Money past a target is not counted.
  expect(board.totals.savedMinor).toBe(1_800_000 * 5 + 4_500_000);
  expect(board.totals.shareMinor - board.totals.toAddMinor).toBe(900_000);
  expect(board.totals.lateCount).toBe(1);
});

it('finds the accounts holding less than is reserved in them', () => {
  const account = (id: string, currentBalanceMinor: number, archived = false) => ({
    id,
    name: id,
    currentBalanceMinor,
    archived,
  });
  const reserved = new Map(['ok', 'short', 'under', 'gone'].map((id) => [id, { reservedMinor: 1000 }]));
  expect(
    shortAccounts(
      [
        account('ok', 1000),
        account('short', 400),
        account('under', -50),
        account('gone', 0, true),
        account('free', -5),
      ],
      reserved
    )
  ).toEqual([
    { id: 'short', name: 'short', shortMinor: 600 },
    { id: 'under', name: 'under', shortMinor: 1000 },
  ]);
});
