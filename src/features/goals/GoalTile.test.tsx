/** What a goal row says: the share, the amounts, one status and its button. Made-up figures. */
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
import { ProgressRule } from '@/features/shared/ProgressRule';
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
  expect(shown).toContain(formatMoney(4000000));
  expect(shown).toContain(`of ${formatMoney(10000000)}`);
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

const rainyDay = (over: Partial<SavingsGoal> = {}) =>
  goal({ name: 'Rainy day', targetAmountMinor: 20000000, currentAmountMinor: 16200000, ...over });
describe('GoalTile', () => {
  it('shows what is saved of the target, the share and the pace', () => {
    const t = texts(render(rainyDay())).join(' | ');
    expect(t).toContain('of ₹2,00,000');
    expect(t).toContain('81%');
    expect(t).toContain('By 31 Dec 2999');
    expect(t).toContain('a month');
    expect(t).not.toContain('to go');
  });

  it('shows no month plan for a goal with no date', () => {
    const t = texts(render(rainyDay({ targetDate: null }))).join(' | ');
    expect(t).toContain('No target date');
    expect(t).not.toContain('a month');
  });

  it('says a goal is past its date', () => {
    const t = texts(render(rainyDay({ targetDate: '2026-01-31' }))).join(' | ');
    expect(t).toContain('Past target date');
    expect(t).toContain('left');
  });

  it('never calls an archived goal behind', () => {
    const t = texts(render(rainyDay({ targetDate: '2026-01-31', archived: true }))).join(' | ');
    expect(t).toContain('By 31 Jan 2026');
    expect(t).not.toContain('Past target date');
  });

  it('fills the progress bar to the saved share', () => {
    expect(render(rainyDay()).root.findByType(ProgressRule).props.pct).toBeCloseTo(81);
  });

  it('has a button to add money, and none on an archived goal', () => {
    const labels = (r: ReactTestRenderer) =>
      r.root.findAll((n) => n.props.accessibilityLabel === 'Add money to Rainy day');
    expect(labels(render(rainyDay())).length).toBeGreaterThan(0);
    expect(labels(render(rainyDay({ archived: true }))).length).toBe(0);
  });

  it('calls the goal reached once the target is met', () => {
    const t = texts(render(rainyDay({ currentAmountMinor: 20000000 }))).join(' | ');
    expect(t).toContain('Reached');
    expect(t).not.toContain('to go');
  });
});
