import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { StyleSheet, Text, View } from 'react-native';
import type { ExpectedRefund } from '@/db/refundTracking';
let mockHide = false;
jest.mock('@/theme/PrivacyContext', () => ({ usePrivacy: () => ({ hideAmounts: mockHide }) }));
jest.mock('@expo/vector-icons/Feather', () => () => null);
jest.mock('@expo/vector-icons/MaterialCommunityIcons', () => () => null);
jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
import { HomeRefunds } from './HomeRefunds';
import { SCREEN } from '@/components/screenStyles';
import { HomeComingUp } from './HomeComingUp';
const refund = (id: string, dueDate: string | null = null): ExpectedRefund => ({
  id,
  transactionId: `tx-${id}`,
  label: `Purchase ${id}`,
  expectedMinor: 10000,
  receivedMinor: 2000,
  remainingMinor: 8000,
  dueDate,
  closed: false,
  currency: 'INR',
  receipts: [],
});
let roots: ReactTestRenderer[] = [];
function render(node: React.ReactElement) {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(node);
  });
  roots.push(tree);
  return tree;
}
const texts = (tree: ReactTestRenderer) =>
  tree.root
    .findAllByType(Text)
    .map((t) => [t.props.children].flat(Infinity).join(''))
    .join(' ');
const press = (tree: ReactTestRenderer, prefix: string) =>
  act(() =>
    tree.root
      .findAll(
        (n) =>
          typeof n.props.accessibilityLabel === 'string' &&
          n.props.accessibilityLabel.startsWith(prefix) &&
          n.props.onPress
      )[0]
      .props.onPress()
  );
afterEach(() => {
  act(() => roots.forEach((r) => r.unmount()));
  roots = [];
  mockHide = false;
});
it('shows the remaining amount and opens the original purchase', () => {
  const open = jest.fn();
  const tree = render(<HomeRefunds refunds={[refund('a')]} failed={false} onOpen={open} />);
  expect(texts(tree)).toContain('₹80');
  expect(texts(tree)).toContain('not included in your balance');
  expect(texts(tree)).toContain('No expected date');
  press(tree, 'Purchase a,');
  expect(open).toHaveBeenCalledWith('tx-a');
});
it('sorts overdue and dated expectations before undated purchases', () => {
  const tree = render(
    <HomeRefunds
      refunds={[refund('none'), refund('later', '2099-01-01'), refund('late', '2020-01-01')]}
      failed={false}
      onOpen={jest.fn()}
    />
  );
  const labels = tree.root
    .findAll(
      (n) =>
        n.props.accessibilityRole === 'button' &&
        n.props.onPress &&
        n.props.accessibilityLabel?.startsWith('Purchase')
    )
    .map((n) => n.props.accessibilityLabel);
  expect(labels[0]).toContain('Purchase late');
  expect(labels[0]).toContain('Overdue');
  expect(labels[2]).toContain('Purchase none');
});
it('masks sensitive amounts in visible and spoken text while retaining other refunds', () => {
  mockHide = true;
  const tree = render(
    <HomeRefunds
      refunds={[{ ...refund('private'), isSensitive: true, remainingMinor: 1234500 }, refund('public')]}
      failed={false}
      onOpen={jest.fn()}
    />
  );
  expect(texts(tree)).not.toContain('12,345');
  expect(texts(tree)).toContain('₹80');
  expect(tree.root.findAll((n) => n.props.accessibilityLabel?.includes('12,345'))).toHaveLength(0);
});
it('expands all purchases and reports query failure with retry', () => {
  const retry = jest.fn();
  const tree = render(
    <HomeRefunds refunds={['a', 'b', 'c', 'd'].map((id) => refund(id))} failed={false} onOpen={jest.fn()} />
  );
  expect(texts(tree)).not.toContain('Purchase d');
  const button = tree.root.findAll((n) => n.props.title === 'See all 4 refunds' && n.props.onPress)[0];
  act(() => button.props.onPress());
  expect(texts(tree)).toContain('Purchase d');
  act(() => tree.update(<HomeRefunds refunds={[]} failed onRetry={retry} />));
  act(() =>
    tree.root.findAll((n) => n.props.title === 'Retry refunds' && n.props.onPress)[0].props.onPress()
  );
  expect(retry).toHaveBeenCalledTimes(1);
});
it.each([true, false])('closes the opened refunds smoothly, then drops them (compact: %s)', (compact) => {
  jest.useFakeTimers();
  try {
    const refunds = ['a', 'b', 'c', 'd'].map((id) => refund(id));
    const tree = render(
      <HomeRefunds refunds={refunds} failed={false} onOpen={jest.fn()} compact={compact} />
    );
    const toggle = () =>
      act(() =>
        tree.root
          .findAll(
            (n) =>
              n.props.onPress &&
              (/refunds pending across/.test(String(n.props.accessibilityLabel ?? '')) ||
                /^(See all|Show less)/.test(String(n.props.title ?? '')))
          )[0]
          .props.onPress()
      );
    toggle();
    // Each purchase once: the first three are not repeated by the panel.
    expect(texts(tree).match(/Purchase d/g)).toHaveLength(1);
    expect(texts(tree).match(/Purchase a/g)).toHaveLength(1);
    toggle();
    expect(texts(tree)).toContain('Purchase d');
    act(() => {
      jest.advanceTimersByTime(500);
    });
    expect(texts(tree)).not.toContain('Purchase d');
  } finally {
    jest.useRealTimers();
  }
});
const comingUpProps = {
  upcoming: { items: [], next: null },
  budgets: [],
  goals: [],
  today: '2026-10-19',
  onSeeAll: jest.fn(),
};

it('shows compact refunds below Upcoming only for pending data or a failed read', () => {
  const props = comingUpProps;
  const tree = render(<HomeComingUp {...props} refunds={[refund('a')]} />);
  expect(texts(tree)).toContain('₹80 refund pending');
  expect(tree.root.findAll((n) => n.props.accessibilityRole === 'tab')).toHaveLength(0);
  act(() => tree.update(<HomeComingUp {...props} refunds={[]} />));
  expect(texts(tree)).not.toContain('refund pending');
  act(() => tree.update(<HomeComingUp {...props} refunds={[]} refundError />));
  expect(texts(tree)).toContain('Couldn’t load refunds');
});

it('lists payments in Upcoming and keeps the full schedule reachable', () => {
  const { router } = require('expo-router');
  const item = (key: string) => ({
    key,
    icon: 'file-text' as const,
    iconBg: '#fff',
    title: key,
    subtitle: 'Due today',
    amountMinor: 10000,
    sign: '-' as const,
    sortDate: comingUpProps.today,
    route: '/recurring' as const,
    urgent: true,
    payable: false,
    pinned: true,
  });
  const all = jest.fn();
  const tree = render(
    <HomeComingUp
      {...comingUpProps}
      upcoming={{ items: [item('First'), item('Second'), item('Third')], next: null }}
      onSeeAll={all}
    />
  );
  expect(texts(tree)).toContain('First');
  expect(texts(tree)).toContain('+2 Second, Third');
  const { UpcomingRow } = require('./UpcomingRow');
  expect(tree.root.findAllByType(UpcomingRow)).toHaveLength(1);
  press(tree, '2 more coming up. Show them');
  expect(texts(tree)).toContain('Second');
  expect(texts(tree)).toContain('Third');
  act(() => tree.root.findAllByType(UpcomingRow)[0].props.onPress());
  expect(router.push).toHaveBeenCalledWith('/recurring');
  press(tree, 'View scheduled, Upcoming');
  expect(all).toHaveBeenCalled();
});

it('sums several pending refunds in the compact view and opens them from the total', () => {
  const open = jest.fn();
  const tree = render(
    <HomeRefunds
      refunds={[refund('a', '2026-10-25'), { ...refund('b'), remainingMinor: 12000 }]}
      failed={false}
      onOpen={open}
      compact
    />
  );
  expect(texts(tree)).toContain('₹200 refunds pending');
  expect(texts(tree)).toContain('2 purchases · excluded from balance');
  expect(texts(tree)).not.toContain('Purchase a');
  press(tree, '₹200 refunds pending');
  expect(texts(tree)).toContain('Purchase a');
  expect(texts(tree)).toContain('Purchase b');
  press(tree, 'Purchase b');
  expect(open).toHaveBeenCalledWith('tx-b');
});

it('keeps a hidden sensitive refund out of the compact total', () => {
  mockHide = true;
  const tree = render(
    <HomeRefunds
      refunds={[refund('a'), { ...refund('b'), remainingMinor: 500000, isSensitive: true }]}
      failed={false}
      compact
    />
  );
  expect(texts(tree)).toContain('₹80 + ₹•••• refunds pending');
  expect(texts(tree)).not.toContain('5,000');
});

it('gives Home’s refund mark the same width as a bill’s, so their text lines up', () => {
  const tree = render(<HomeRefunds refunds={[refund('a')]} failed={false} onOpen={jest.fn()} compact />);
  const widths = tree.root.findAllByType(View).map((v) => StyleSheet.flatten(v.props.style)?.width);
  expect(widths).toContain(SCREEN.mark);
  expect(widths).not.toContain(SCREEN.lead);
});
