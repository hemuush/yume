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
import { LevelFill } from '@/features/budgets/LevelFill';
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
function render(
  g: SavingsGoal,
  account?: Account,
  onContribute = jest.fn(),
  more: Partial<React.ComponentProps<typeof GoalTile>> = { big: true }
) {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(
      <GoalTile goal={g} account={account} onOpen={jest.fn()} onContribute={onContribute} {...more} />
    );
  });
  return r;
}
beforeEach(() => {
  mockHide = false;
  jest.clearAllMocks();
});

it('shows the name, what is left, the share and its date, and says what is saved aloud', () => {
  const tree = render(goal());
  const shown = texts(tree);
  expect(shown).toContain('Goa trip');
  expect(shown.join(' | ')).toContain(formatMoney(6000000));
  expect(shown).toContain('By Dec 2999');
  expect(shown).toContain('40%');
  const said = tree.root.findAll((n) => n.props.testID === 'goal-card')[0].props.accessibilityLabel;
  expect(said).toContain(`${formatMoney(4000000)} of ${formatMoney(10000000)}, 40% saved`);
});

it('holding a small tile adds money; one that is reached or archived has nothing to add', () => {
  const onContribute = jest.fn();
  const hold = (tree: ReactTestRenderer) =>
    tree.root.findAll((n) => n.props.testID === 'goal-card')[0].props.onLongPress;
  const tree = render(goal(), undefined, onContribute, {});
  expect(tree.root.findAll((n) => n.props.accessibilityLabel === 'Add money to Goa trip')).toHaveLength(0);
  act(() => hold(tree)());
  expect(onContribute).toHaveBeenCalledTimes(1);
  expect(hold(render(goal({ archived: true }), undefined, onContribute, {}))).toBeUndefined();
  expect(hold(render(goal({ currentAmountMinor: 10000000 }), undefined, onContribute, {}))).toBeUndefined();
});

it('says how late the usual month makes it, and that its account is short', () => {
  const dated = goal({
    targetDate: `${new Date().getFullYear() + 1}-01-31`,
    createdAt: '2020-01-01 00:00:00',
  });
  const flow = { id: 'g1', monthMinor: 0, recentMinor: 300000 };
  expect(texts(render(dated, undefined, jest.fn(), { flow })).join(' | ')).toMatch(/months late/);
  const reserved = { ...dated, linkedAccountId: 'a1', reservesAccount: true };
  const account = { id: 'a1', name: 'HDFC', archived: false } as Account;
  const shown = texts(render(reserved, account, jest.fn(), { flow, short: true, big: true }));
  expect(shown).toContain('Account short');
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
  expect(texts(tree)).toContain('By Dec 2999');
  const button = tree.root.find((n) => n.props.accessibilityLabel === 'Move money to Goa trip');
  act(() => button.props.onPress({ stopPropagation: jest.fn() }));
  expect(jest.mocked(router.push).mock.calls[0][0]).toMatch(
    /^\/add-transaction\?type=transfer&toAccountId=a1&amount=\d+$/
  );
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
  expect(tree.root.findAll((n) => n.props.accessibilityLabel === 'Move money to Goa trip')).toHaveLength(0);
  expect(tree.root.findAll((n) => n.props.testID === 'goal-card')[0].props.onLongPress).toBeUndefined();
  act(() => tree.unmount());
});

const rainyDay = (over: Partial<SavingsGoal> = {}) =>
  goal({ name: 'Rainy day', targetAmountMinor: 20000000, currentAmountMinor: 16200000, ...over });
describe('GoalTile', () => {
  it('shows what is left, the share and this month\u2019s amount on its button', () => {
    const t = texts(render(rainyDay())).join(' | ');
    expect(t).toContain('₹38,000');
    expect(t).toContain('81%');
    expect(t).toContain('By Dec 2999');
    expect(t).toMatch(/\+ ₹\d+/);
  });

  it('names where an undated goal is kept, or says it has no date', () => {
    const undated = rainyDay({ targetDate: null });
    expect(texts(render(undated, undefined, jest.fn(), {}))).toContain('No date');
    const account = { id: 'a1', name: 'HDFC', archived: false } as Account;
    const kept = { ...undated, linkedAccountId: 'a1' };
    expect(texts(render({ ...kept, reservesAccount: true }, account))).toContain('In HDFC');
    expect(texts(render({ ...kept, tracksAccount: true }, account))).toContain('Following HDFC');
  });

  it('says a goal is past its date', () => {
    const t = texts(render(rainyDay({ targetDate: '2026-01-31' }))).join(' | ');
    expect(t).toMatch(/Was due (31 Jan|Jan 31)/);
    expect(t).toContain('+ Add');
  });

  it('fills the tile to the saved share', () => {
    expect(render(rainyDay()).root.findByType(LevelFill).props.level).toBeCloseTo(0.81);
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
