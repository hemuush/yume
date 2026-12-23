/** What a goal needs to finish on time, and whether it is ahead of that. All figures are made up. */
import { createdLocalDate, goalPlan } from './goalPlan';

const TODAY = '2026-10-02';

const goal = (over: Partial<Parameters<typeof goalPlan>[0]> = {}) => ({
  currentAmountMinor: 16200000,
  targetAmountMinor: 20000000,
  targetDate: '2026-12-31',
  createdAt: '2026-01-01 00:00:00',
  ...over,
});

describe('goalPlan', () => {
  it('counts the part month and rounds the monthly amount up', () => {
    const p = goalPlan(goal(), TODAY);
    expect(p.toGoMinor).toBe(3800000);
    expect(p.monthsLeft).toBe(3);
    expect(p.perMonthMinor).toBe(1266667);
    expect(p.pastDue).toBe(false);
  });

  it('counts exactly the months to the same day as whole months', () => {
    expect(goalPlan(goal({ targetDate: '2027-03-02' }), TODAY).monthsLeft).toBe(5);
    expect(goalPlan(goal({ targetDate: '2027-03-31' }), TODAY).monthsLeft).toBe(6);
  });

  it('is ahead when the saved share is past the even-saving line', () => {
    expect(goalPlan(goal(), TODAY).pace).toBe('ahead');
  });

  it('is on pace within the slack either side of the line', () => {
    expect(goalPlan(goal({ currentAmountMinor: 15200000 }), TODAY).pace).toBe('onPace');
  });

  it('is behind when well under the line', () => {
    const p = goalPlan(
      goal({
        currentAmountMinor: 2800000,
        targetAmountMinor: 8000000,
        targetDate: '2027-03-31',
        createdAt: '2026-03-01 00:00:00',
      }),
      TODAY
    );
    expect(p.pace).toBe('behind');
    expect(p.monthsLeft).toBe(6);
    expect(p.perMonthMinor).toBe(866667);
  });

  it('has no month plan or pace without a target date', () => {
    expect(goalPlan(goal({ targetDate: null }), TODAY)).toMatchObject({
      toGoMinor: 3800000,
      monthsLeft: null,
      perMonthMinor: null,
      pace: null,
    });
  });

  it('has nothing left to plan once the goal is reached', () => {
    expect(goalPlan(goal({ currentAmountMinor: 20500000 }), TODAY)).toMatchObject({
      toGoMinor: 0,
      perMonthMinor: null,
      pace: null,
    });
  });

  it('is behind with no monthly amount once the date has passed', () => {
    expect(goalPlan(goal({ targetDate: '2026-09-30' }), TODAY)).toMatchObject({
      pastDue: true,
      pace: 'behind',
      perMonthMinor: null,
      monthsLeft: 0,
    });
  });
});

describe('createdLocalDate', () => {
  it('reads SQLite’s UTC timestamp as the local calendar day it fell on', () => {
    const utc = new Date('2026-03-01T23:30:00Z');
    const local = `${utc.getFullYear()}-${String(utc.getMonth() + 1).padStart(2, '0')}-${String(utc.getDate()).padStart(2, '0')}`;
    expect(createdLocalDate('2026-03-01 23:30:00')).toBe(local);
  });

  it('honours an explicit zone and passes a plain date through', () => {
    expect(createdLocalDate('2026-03-01T12:00:00+05:30')).toBe(createdLocalDate('2026-03-01 06:30:00'));
    expect(createdLocalDate('2026-03-01')).toBe('2026-03-01');
  });
});
