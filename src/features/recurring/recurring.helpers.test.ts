import { RecurringRule } from '@/types';
import { previewRuns, sortRunning, typedInterval } from './recurring.helpers';

const rule = (over: Partial<RecurringRule>): RecurringRule =>
  ({
    id: 'r',
    type: 'expense',
    accountId: 'a',
    toAccountId: null,
    categoryId: 'c',
    amountMinor: 100000,
    note: '',
    paymentMode: null,
    frequency: 'monthly',
    intervalCount: 1,
    nextRunDate: '2026-11-01',
    endDate: null,
    active: true,
    ...over,
  }) as RecurringRule;

describe('sortRunning', () => {
  it('puts expenses first, then income, then transfers, biggest month first within each', () => {
    const sorted = sortRunning([
      rule({ id: 'transfer', type: 'transfer', amountMinor: 900000 }),
      rule({ id: 'small', amountMinor: 10000 }),
      rule({ id: 'income', type: 'income', amountMinor: 4800000 }),
      rule({ id: 'big', amountMinor: 500000 }),
      rule({ id: 'yearly', amountMinor: 120000, frequency: 'yearly' }),
    ]);
    expect(sorted.map((r) => r.id)).toEqual(['big', 'small', 'yearly', 'income', 'transfer']);
  });
});

describe('typedInterval', () => {
  it('keeps what is typed inside what a rule may have', () => {
    expect(typedInterval('', 'monthly')).toBe(1);
    expect(typedInterval('0', 'monthly')).toBe(1);
    expect(typedInterval('3', 'monthly')).toBe(3);
    expect(typedInterval('999', 'yearly')).toBe(10);
  });
});

describe('previewRuns', () => {
  const base = {
    editing: null,
    startDate: '2027-01-31',
    frequency: 'monthly' as const,
    interval: 1,
    anchorDay: undefined,
    endDate: null,
  };
  it('steps from the first date, keeping its day through short months', () => {
    expect(previewRuns(base)).toEqual(['2027-01-31', '2027-02-28', '2027-03-31']);
  });
  it('stops at the end date, and shows nothing when the end comes first', () => {
    expect(previewRuns({ ...base, endDate: '2027-02-28' })).toEqual(['2027-01-31', '2027-02-28']);
    expect(previewRuns({ ...base, endDate: '2027-01-30' })).toEqual([]);
  });
  it('keeps an edited rule’s real day, and the date a postponed run was moved from', () => {
    const editing = rule({ nextRunDate: '2027-02-28', anchorDay: 31 });
    expect(previewRuns({ ...base, editing, startDate: '2027-02-28' })).toEqual([
      '2027-02-28',
      '2027-03-31',
      '2027-04-30',
    ]);
    const moved = rule({ nextRunDate: '2027-02-10', scheduledDate: '2027-02-05', anchorDay: 5 });
    expect(previewRuns({ ...base, editing: moved, startDate: '2027-02-10' })).toEqual([
      '2027-02-10',
      '2027-03-05',
      '2027-04-05',
    ]);
  });
  it('previews what the save keeps when only the interval changes', () => {
    const editing = rule({ nextRunDate: '2027-02-28', anchorDay: 31 });
    expect(previewRuns({ ...base, editing, startDate: '2027-02-28', interval: 2 })).toEqual([
      '2027-02-28',
      '2027-04-30',
      '2027-06-30',
    ]);
    expect(
      previewRuns({ ...base, editing, startDate: '2027-02-28', interval: 1, frequency: 'weekly' })
    ).toEqual(['2027-02-28', '2027-03-07', '2027-03-14']);
    // 31 January moved to 5 February: every 2 months from January is March, not April.
    const moved = rule({ nextRunDate: '2027-02-05', scheduledDate: '2027-01-31', anchorDay: 31 });
    expect(previewRuns({ ...base, editing: moved, startDate: '2027-02-05', interval: 2 })).toEqual([
      '2027-02-05',
      '2027-03-31',
      '2027-05-31',
    ]);
    // A yearly run moved by two months can't step back to a month before it.
    const yearly = rule({
      nextRunDate: '2027-03-05',
      scheduledDate: '2027-01-10',
      anchorDay: 10,
      frequency: 'yearly',
    });
    expect(previewRuns({ ...base, editing: yearly, startDate: '2027-03-05' })).toEqual([
      '2027-03-05',
      '2027-04-10',
      '2027-05-10',
    ]);
  });
});
