/** What a goal card in the grid says: the share, the amounts, one status chip and its button. Made-up figures. */
import { create, act, ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
let mockHide = false;
jest.mock('@/theme/PrivacyContext', () => ({
  usePrivacy: () => ({ hideAmounts: mockHide, toggleHideAmounts: jest.fn() }),
}));

import { router } from 'expo-router';
import { formatMoney } from '@/lib/money';
import { GoalTile } from './GoalTile';
import type { Account, SavingsGoal } from '@/types';

const goal = (over: Partial<SavingsGoal> = {}): SavingsGoal => ({
  id: 'g1',
  name: 'Goa trip',
  targetAmountMinor: 10000000,
  currentAmountMinor: 4000000,
  targetDate: '2999-12-31',
  linkedAccountId: null,
  tracksAccount: false,
  noteToSelf: null,
  letterRevealed: false,
  archived: false,
  createdAt: '2026-01-01 00:00:00',
  ...over,
});
const texts = (r: ReactTestRenderer) =>
  r.root.findAllByType(Text).map((t) => [t.props.children].flat().join(''));
function render(g: SavingsGoal, account?: Account, onContribute = jest.fn()) {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(<GoalTile goal={g} account={account} onOpen={jest.fn()} onContribute={onContribute} />);
  });
  return r;
}
beforeEach(() => {
  mockHide = false;
  jest.clearAllMocks();
});

it('shows the name, the saved of target, the share and its date', () => {
  const shown = texts(render(goal()));
  expect(shown).toContain('Goa trip');
  expect(shown).toContain(`${formatMoney(4000000)} of ${formatMoney(10000000)}`);
  expect(shown.some((t) => t.startsWith('By ') && t.includes('2999'))).toBe(true);
  expect(shown).toContain('40%');
});

it('adds money through its button', () => {
  const onContribute = jest.fn();
  const tree = render(goal(), undefined, onContribute);
  const button = tree.root.find((n) => n.props.accessibilityLabel === 'Add money to Goa trip');
  for (let parent = button.parent; parent; parent = parent.parent) {
    expect(parent.props.testID).not.toBe('goal-card');
  }
  act(() => button.props.onPress({ stopPropagation: jest.fn() }));
  expect(onContribute).toHaveBeenCalledTimes(1);
});

it('moves money into the followed account instead, and says so', () => {
  const account = { id: 'a1', name: 'HDFC', archived: false } as Account;
  const tree = render(goal({ tracksAccount: true, linkedAccountId: 'a1' }), account);
  expect(texts(tree)).toContain('Following HDFC');
  const button = tree.root.find((n) => n.props.accessibilityLabel === 'Move money to Goa trip');
  act(() => button.props.onPress({ stopPropagation: jest.fn() }));
  expect(router.push).toHaveBeenCalledWith('/add-transaction?type=transfer&toAccountId=a1');
});

it('withholds the share and the target while amounts are hidden', () => {
  mockHide = true;
  const shown = texts(render(goal()));
  expect(shown.join(' ')).not.toMatch(/[0-9]+%/);
  expect(shown.join(' ')).not.toContain('₹10,00,000');
});

it('reserves 100% for a completed goal', () => {
  const tree = render(goal({ currentAmountMinor: 9999999 }));
  expect(texts(tree)).toContain('99%');
  expect(texts(tree)).not.toContain('Reached');
  act(() => tree.unmount());
});

it('explains a disabled transfer when the followed account is unavailable', () => {
  const tree = render(goal({ tracksAccount: true, linkedAccountId: 'missing' }));
  expect(texts(tree)).toContain('Linked account unavailable');
  expect(tree.root.findByProps({ accessibilityLabel: 'Move money to Goa trip' }).props.disabled).toBe(true);
  act(() => tree.unmount());
});
