/** Home's Upcoming on screen: payments due in the next 10 days, folded to one row that opens and closes in place. */
import { Text } from 'react-native';
import { create, act, ReactTestRenderer } from 'react-test-renderer';

jest.mock('@expo/vector-icons/Feather', () => () => null);
jest.mock('@/components/MaterialCommunityIcons', () => () => null);
jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
let mockHide = false;
jest.mock('@/theme/PrivacyContext', () => ({ usePrivacy: () => ({ hideAmounts: mockHide }) }));
jest.mock('@/theme/AccentContext', () => ({
  useAccent: () => ({ accent: '#8FCBFF', secondary: '#8FE8C8', dot: '#F0876A' }),
}));

import { HomeComingUp } from './HomeComingUp';
import type { UpcomingItem } from './upcomingItems';
import { addDaysToIsoDate, toLocalIsoDate } from '@/lib/date';
import { router } from 'expo-router';

const today = toLocalIsoDate(new Date());
const inDays = (n: number) => addDaysToIsoDate(today, n);

const payment = (key: string, days: number): UpcomingItem => ({
  key,
  title: key,
  subtitle: 'Due soon',
  amountMinor: 450000,
  sign: '-',
  sortDate: inDays(days),
  route: '/recurring',
  urgent: days <= 0,
  payable: false,
  pinned: days <= 3,
});
const texts = (r: ReactTestRenderer) =>
  r.root.findAllByType(Text).map((t) =>
    [t.props.children]
      .flat(Infinity)
      .filter((c) => typeof c === 'string')
      .join('')
  );
const press = (r: ReactTestRenderer, label: string) =>
  act(() => r.root.find((n) => n.props.onPress && n.props.accessibilityLabel === label).props.onPress());

const base = {
  upcoming: { items: [payment('Rent', 2), payment('Gym', 4), payment('Net', 6)], next: null },
  today,
  onSeeAll: jest.fn(),
};
const moreButton = (r: ReactTestRenderer) =>
  r.root.findAll(
    (n) => n.props.onPress && /more coming up/.test(String(n.props.accessibilityLabel ?? ''))
  )[0];
/** Renders Upcoming opened out, as most of these tests need; `folded` keeps Home's closed first view. */
function render(over: Partial<React.ComponentProps<typeof HomeComingUp>> = {}, folded = false) {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(<HomeComingUp {...base} {...over} />);
  });
  const more = moreButton(r);
  if (!folded && more) act(() => more.props.onPress());
  return r;
}
afterEach(() => {
  mockHide = false;
  jest.clearAllMocks();
});

it('lists payments soonest first, whatever order they come in', () => {
  const r = render({
    upcoming: { items: [payment('Net', 6), payment('Rent', 2), payment('Gym', 4)], next: null },
  });
  expect(texts(r).filter((t) => ['Rent', 'Gym', 'Net'].includes(t))).toEqual(['Rent', 'Gym', 'Net']);
  act(() => r.unmount());
});

it('leaves out a payment due after 10 days', () => {
  const r = render({ upcoming: { items: [payment('Rent', 2), payment('Far', 11)], next: null } });
  expect(texts(r)).toContain('Rent');
  expect(texts(r)).not.toContain('Far');
  act(() => r.unmount());
});

it('offers retry while retaining the last available rows', () => {
  const onRetry = jest.fn();
  const r = render({ loadFailed: true, onRetry });
  expect(texts(r)).toContain('Rent');
  press(r, 'Retry loading upcoming items');
  expect(onRetry).toHaveBeenCalledTimes(1);
  act(() => r.unmount());
});

it('offers Review for an overdue payment without a direct payment action', () => {
  const r = render({
    upcoming: {
      items: [{ ...payment('Rent', -1), subtitle: 'One day late', ruleId: 'rent-rule' }],
      next: null,
    },
  });
  expect(texts(r)).toContain('Review');
  press(r, 'Rent, One day late, −₹4,500, Overdue, Review');
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/recurring',
    params: { tab: 'upcoming', upcoming: inDays(-1), rule: 'rent-rule' },
  });
  act(() => r.unmount());
});

it('names the next payment when nothing is due in the next 10 days', () => {
  const salary = { ...payment('Salary', 12), sign: '+' as const };
  const r = render({ upcoming: { items: [], next: null, all: [salary, payment('Insurance', 20)] } });
  const line = texts(r).find((t) => t.startsWith('Next: '));
  expect(line).toContain('Insurance');
  expect(texts(r).join(' ')).not.toContain('Salary');
  act(() => r.unmount());
});

it('says when nothing is due in the next 10 days and still opens Scheduled', () => {
  const r = render({ upcoming: { items: [], next: null } });
  expect(texts(r)).toContain('Nothing due in the next 10 days');
  press(r, 'Nothing due in the next 10 days. Open Scheduled');
  expect(base.onSeeAll).toHaveBeenCalled();
  act(() => r.unmount());
});

it('says a foreign card’s bill in the card’s own currency', () => {
  const bill = { ...payment('Travel bill', 2), payable: true, currency: 'USD' };
  const r = render({ upcoming: { items: [bill], next: null } });
  expect(texts(r).join(' ')).toContain('$4,500');
  expect(texts(r).join(' ')).not.toContain('₹');
  act(() => r.unmount());
  const later = render({ upcoming: { items: [], next: null, all: [{ ...bill, sortDate: inDays(20) }] } });
  expect(texts(later).find((t) => t.startsWith('Next: '))).toContain('$4,500');
  act(() => later.unmount());
});

describe('the closed first view', () => {
  // The rows leave once the panel has closed over them.
  beforeAll(() => jest.useFakeTimers());
  afterAll(() => jest.useRealTimers());

  it('shows the most pressing row and names what else follows', () => {
    const r = render({}, true);
    expect(texts(r)).toContain('Rent');
    expect(texts(r)).toContain('Gym, Net');
    expect(texts(r)).not.toContain('Gym');
    expect(texts(r)).toContain('+2');
    act(() => r.unmount());
  });
  it('opens the rest in place, and Show less folds it again', () => {
    const r = render({}, true);
    act(() => moreButton(r).props.onPress());
    expect(texts(r)).toEqual(expect.arrayContaining(['Rent', 'Gym', 'Net', 'Show less']));
    expect(router.push).not.toHaveBeenCalled();
    press(r, 'Show less');
    expect(texts(r)).toContain('Gym, Net');
    // Still there while the panel closes, so nothing snaps shut.
    expect(texts(r)).toContain('Gym');
    act(() => {
      jest.advanceTimersByTime(500);
    });
    expect(texts(r)).not.toContain('Gym');
    expect(texts(r)).toContain('+2');
    act(() => r.unmount());
  });
  it('has no more row when only one thing is coming up', () => {
    const r = render({ upcoming: { items: [payment('Rent', 2)], next: null } }, true);
    expect(moreButton(r)).toBeUndefined();
    act(() => r.unmount());
  });
});

it('says "Due soon" once for payments due the same day, and again on a new day', () => {
  const r = render({
    upcoming: { items: [payment('A', 5), payment('B', 5), payment('C', 6)], next: null },
  });
  expect(texts(r).filter((t) => t === 'Due soon')).toHaveLength(2);
  act(() => r.unmount());
});

it('shows late pay and a late SIP waiting to be recorded, each with Review and what it is', () => {
  const waiting = (key: string, sign: '+' | '', amountMinor: number): UpcomingItem => ({
    ...payment(key, -3),
    subtitle: 'Overdue by 3 days',
    sign,
    amountMinor,
    toRecord: true,
    ruleId: key,
  });
  const long = 'SIP · A very long fund name that will not fit on one line of a small phone';
  const r = render({
    upcoming: { items: [waiting('Salary', '+', 123456789012), waiting(long, '', 500000)], next: null },
  });
  expect(texts(r).filter((t) => t === 'Review')).toHaveLength(2);
  const labels = r.root
    .findAll((n) => n.props.onPress && typeof n.props.accessibilityLabel === 'string')
    .map((n) => n.props.accessibilityLabel as string);
  expect(labels.find((l) => l.startsWith('Salary'))).toMatch(/Overdue by 3 days, \+₹.*Review$/);
  expect(labels.find((l) => l.startsWith(long))).toMatch(/Overdue by 3 days, ₹5,000.*Review$/);
  act(() => r.unmount());
});

it('leaves out the total when the one payment listed is all of it', () => {
  const one = { items: [payment('Rent', 2)], next: null };
  const parts = new Map([['Rent', { totalMinor: 450000 }]]) as never;
  const summary = (r: ReactTestRenderer) => texts(r).some((t) => t.includes('still to pay this month'));
  const only = render({ upcoming: one, stillToPayMinor: 450000, stillToPayParts: parts });
  expect(summary(only)).toBe(false);
  const more = render({ upcoming: one, stillToPayMinor: 900000, stillToPayParts: parts });
  expect(summary(more)).toBe(true);
  act(() => only.unmount());
  act(() => more.unmount());
});
