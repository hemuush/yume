/** Home's Scheduled on screen: the most pressing payment due in the next 10 days, and one line for the rest. */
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
const moreLineOf = (r: ReactTestRenderer) =>
  r.root.findAll(
    (n) => n.props.onPress && /(more payments?|more coming up)/.test(String(n.props.accessibilityLabel ?? ''))
  )[0];
function render(over: Partial<React.ComponentProps<typeof HomeComingUp>> = {}) {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(<HomeComingUp {...base} {...over} />);
  });
  return r;
}
afterEach(() => {
  mockHide = false;
  jest.clearAllMocks();
});

it('shows the soonest payment, whatever order they come in, and counts the rest', () => {
  const r = render({
    upcoming: { items: [payment('Net', 6), payment('Rent', 2), payment('Gym', 4)], next: null },
  });
  expect(texts(r).filter((t) => ['Rent', 'Gym', 'Net'].includes(t))).toEqual(['Rent']);
  expect(texts(r)).toContain('2 more coming up');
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

describe('the line for the rest', () => {
  const parts = (entries: [string, number, number][]) =>
    new Map(entries.map(([key, count, totalMinor]) => [key, { count, totalMinor }]));

  it('counts this month’s other payments and what they come to, and opens Scheduled', () => {
    const r = render({
      upcoming: { items: [payment('Rent', 2)], next: null },
      stillToPayMinor: 1_350_000,
      stillToPayParts: parts([
        ['Rent', 1, 450000],
        ['Later', 2, 900000],
      ]),
    });
    expect(texts(r)).toEqual(expect.arrayContaining(['2 more payments', '₹9,000']));
    press(r, '2 more payments. ₹9,000. Open Scheduled');
    expect(base.onSeeAll).toHaveBeenCalled();
    act(() => r.unmount());
  });

  it('is left out when the one payment shown is all there is to pay', () => {
    const r = render({
      upcoming: { items: [payment('Rent', 2)], next: null },
      stillToPayMinor: 450000,
      stillToPayParts: parts([['Rent', 1, 450000]]),
    });
    expect(moreLineOf(r)).toBeUndefined();
    act(() => r.unmount());
  });

  it('is left out when only one thing is coming up', () => {
    const r = render({ upcoming: { items: [payment('Rent', 2)], next: null } });
    expect(moreLineOf(r)).toBeUndefined();
    act(() => r.unmount());
  });
});

it('shows late pay waiting to be recorded, with Review and what it is', () => {
  const waiting = (key: string, sign: '+' | '', amountMinor: number): UpcomingItem => ({
    ...payment(key, -3),
    subtitle: 'Overdue by 3 days',
    sign,
    amountMinor,
    toRecord: true,
    ruleId: key,
  });
  const long = 'SIP · A very long fund name that will not fit on one line of a small phone';
  for (const [item, spoken] of [
    [waiting('Salary', '+', 123456789012), /^Salary, Overdue by 3 days, \+₹.*Review$/],
    [waiting(long, '', 500000), /^SIP .*Overdue by 3 days, ₹5,000.*Review$/],
  ] as const) {
    const r = render({ upcoming: { items: [item], next: null } });
    expect(texts(r)).toContain('Review');
    const labels = r.root
      .findAll((n) => n.props.onPress && typeof n.props.accessibilityLabel === 'string')
      .map((n) => n.props.accessibilityLabel as string);
    expect(labels.some((label) => spoken.test(label))).toBe(true);
    act(() => r.unmount());
  }
});
