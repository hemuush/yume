/** The ring's "bill due" dots: money to pay only. All figures are made up. */
import { billDaysIn, type Upcoming, type UpcomingItem } from './upcomingItems';

const item = (sortDate: string, sign: UpcomingItem['sign']) => ({ sortDate, sign }) as UpcomingItem;

it('marks the days with money to pay, once each, and no transfer or income', () => {
  const upcoming: Upcoming = {
    items: [],
    next: null,
    all: [
      item('2026-10-03', '-'),
      item('2026-10-03', '-'),
      item('2026-10-05', ''),
      item('2026-10-07', '+'),
      item('2026-10-28', '-'),
      item('2026-11-02', '-'),
    ],
  };
  expect(billDaysIn(upcoming, '2026-10')).toEqual([3, 28]);
});
