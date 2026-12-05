import { buildComingUp } from './comingUp';
import type { Upcoming, UpcomingItem } from './upcomingItems';
import { addDaysToIsoDate, toLocalIsoDate } from '@/lib/date';

const today = toLocalIsoDate(new Date());
const inDays = (n: number) => addDaysToIsoDate(today, n);
const payment = (key: string, days: number, over: Partial<UpcomingItem> = {}): UpcomingItem => ({
  key,
  icon: 'calendar',
  iconBg: '#fff',
  title: key,
  subtitle: '',
  amountMinor: 10000,
  sign: '-',
  sortDate: inDays(days),
  route: '/recurring',
  urgent: false,
  payable: false,
  pinned: false,
  ...over,
});
const upcoming = (items: UpcomingItem[]): Upcoming => ({ items, next: null, all: items });
const keys = (items: { key: string }[]) => items.map((i) => i.key);

describe('buildComingUp', () => {
  it('puts what is due today or soonest first', () => {
    const items = buildComingUp({
      upcoming: upcoming([payment('later', 9), payment('soon', 2), payment('today', 0)]),
      today,
    });
    expect(keys(items)).toEqual(['today', 'soon', 'later']);
  });

  it('keeps a source’s own order within the same rank', () => {
    const items = buildComingUp({ upcoming: upcoming([payment('a', 4), payment('b', 5)]), today });
    expect(keys(items)).toEqual(['a', 'b']);
  });

  it('leaves out income, free items and anything due after 10 days, and keeps overdue ones', () => {
    const items = buildComingUp({
      upcoming: upcoming([
        payment('salary', 1, { sign: '+' }),
        payment('far', 11),
        payment('free', 2, { amountMinor: 0 }),
        payment('late', -3),
        payment('rent', 3),
      ]),
      today,
    });
    expect(keys(items)).toEqual(['late', 'rent']);
  });

  it('falls back to items and next when the full schedule is not given', () => {
    const items = buildComingUp({
      upcoming: { items: [payment('now', 0)], next: payment('next', 10) },
      today,
    });
    expect(keys(items)).toEqual(['now', 'next']);
  });
});
