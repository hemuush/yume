import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { Account, RecurringRule } from '@/types';
import { Text } from 'react-native';
const mockPrivacy = { hideAmounts: false };
jest.mock('@/theme/PrivacyContext', () => ({ usePrivacy: () => mockPrivacy }));
jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/db/annualBills', () => ({
  ...jest.requireActual('@/db/annualBills'),
  getAnnualBillGoal: jest.fn(async () => null),
  prepareAnnualBill: jest.fn(async () => 'goal'),
  unlinkAnnualBill: jest.fn(async () => {}),
  matchGoalToAnnualBill: jest.fn(async () => {}),
}));
jest.mock('@/db/savingsGoals', () => ({ listSavingsGoals: jest.fn(async () => []) }));
import { dayMonthYear } from '@/lib/dateLabels';
import { AnnualBillPreparation } from './AnnualBillPreparation';
import { prepareAnnualBill, getAnnualBillGoal, matchGoalToAnnualBill } from '@/db/annualBills';
it('creates preparation only after the user selects its funding account', async () => {
  let tree!: ReactTestRenderer;
  const rule = {
    id: 'annual',
    accountId: 'bank',
    type: 'expense',
    frequency: 'yearly',
    active: true,
    amountMinor: 240000,
    nextRunDate: '2027-04-12',
  } as RecurringRule;
  await act(async () => {
    tree = create(
      <AnnualBillPreparation
        rule={rule}
        accounts={[{ id: 'bank', name: 'Bank', type: 'bank', currency: 'INR' } as Account]}
        onNavigate={jest.fn()}
      />
    );
  });
  expect(tree.root.findAll((n) => n.props.title === 'Create goal')).toHaveLength(0);
  await act(async () =>
    tree.root
      .find((n) => n.props.accessibilityLabel === 'Set money aside' && typeof n.props.onPress === 'function')
      .props.onPress()
  );
  expect(tree.root.find((n) => n.props.title === 'Create goal').props.disabled).toBe(true);
  await act(async () =>
    tree.root.find((n) => n.props.label === 'Bank' && typeof n.props.onPress === 'function').props.onPress()
  );
  await act(async () =>
    tree.root
      .find((n) => n.props.title === 'Create goal' && typeof n.props.onPress === 'function')
      .props.onPress()
  );
  expect(prepareAnnualBill).toHaveBeenCalledWith('annual', { accountId: 'bank' });
  await act(async () => tree.unmount());
});
it('does not offer preparation setup for a paused recurring entry', async () => {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      <AnnualBillPreparation
        rule={
          {
            id: 'paused',
            accountId: 'bank',
            amountMinor: 240000,
            nextRunDate: '2027-04-12',
            active: false,
          } as RecurringRule
        }
        accounts={[]}
        onNavigate={jest.fn()}
      />
    );
  });
  expect(tree.root.findAll((n) => n.props.accessibilityLabel === 'Set money aside')).toHaveLength(0);
  expect(tree.root.findAll((n) => n.props.title === 'Create goal')).toHaveLength(0);
  await act(async () => tree.unmount());
});
it('offers an explicit retry after a preparation read fails', async () => {
  jest.mocked(getAnnualBillGoal).mockRejectedValueOnce(new Error('Database unavailable'));
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      <AnnualBillPreparation
        rule={
          {
            id: 'annual',
            accountId: 'bank',
            amountMinor: 240000,
            nextRunDate: '2027-04-12',
            active: true,
          } as RecurringRule
        }
        accounts={[]}
        onNavigate={jest.fn()}
      />
    );
  });
  await act(async () =>
    tree.root.find((n) => n.props.title === 'Retry' && typeof n.props.onPress === 'function').props.onPress()
  );
  await act(async () =>
    tree.root
      .find((n) => n.props.accessibilityLabel === 'Set money aside' && typeof n.props.onPress === 'function')
      .props.onPress()
  );
  expect(tree.root.find((n) => n.props.title === 'Create goal').props.disabled).toBe(true);
  await act(async () => tree.unmount());
});

it.each([false, true])('only masks unreserved preparation for a sensitive bill: %s', async (sensitive) => {
  mockPrivacy.hideAmounts = true;
  jest.mocked(getAnnualBillGoal).mockResolvedValueOnce(null);
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      <AnnualBillPreparation
        rule={
          {
            id: 'annual',
            accountId: 'bank',
            amountMinor: 240000,
            nextRunDate: '2099-04-12',
            active: true,
          } as RecurringRule
        }
        accounts={[]}
        onNavigate={jest.fn()}
        sensitive={sensitive}
      />
    );
  });
  const text = tree.root
    .findAllByType(Text)
    .map((n) => [n.props.children].flat().join(''))
    .join(' ');
  expect(text.includes('₹2,400')).toBe(!sensitive);
  expect(text.includes('••••')).toBe(sensitive);
  await act(async () => tree.unmount());
  mockPrivacy.hideAmounts = false;
});

it('keeps linked goal reservations private while showing an ordinary bill amount', async () => {
  mockPrivacy.hideAmounts = true;
  jest
    .mocked(getAnnualBillGoal)
    .mockResolvedValueOnce({ id: 'goal', name: 'Preparation', archived: 0, reserved_amount_minor: 120000 });
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      <AnnualBillPreparation
        rule={
          {
            id: 'annual',
            accountId: 'bank',
            amountMinor: 240000,
            nextRunDate: '2099-04-12',
            active: true,
          } as RecurringRule
        }
        accounts={[]}
        onNavigate={jest.fn()}
      />
    );
  });
  const text = tree.root
    .findAllByType(Text)
    .map((n) => [n.props.children].flat().join(''))
    .join(' ');
  expect(text).toContain('₹2,400');
  expect(text).not.toContain('₹1,200');
  expect(text).toContain('••••');
  await act(async () => tree.unmount());
  mockPrivacy.hideAmounts = false;
});

it('offers only goals in the bill’s own currency', async () => {
  const { listSavingsGoals } = require('@/db/savingsGoals');
  listSavingsGoals.mockResolvedValueOnce([
    { id: 'g1', name: 'Rupee goal', linkedAccountId: 'bank', reservesAccount: true },
    { id: 'g2', name: 'Dollar goal', linkedAccountId: 'usd', reservesAccount: true },
  ]);
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      <AnnualBillPreparation
        rule={
          {
            id: 'annual',
            accountId: 'bank',
            type: 'expense',
            frequency: 'yearly',
            active: true,
            amountMinor: 240000,
            nextRunDate: '2027-04-12',
          } as RecurringRule
        }
        accounts={[
          { id: 'bank', name: 'Bank', type: 'bank', currency: 'INR' } as Account,
          { id: 'usd', name: 'Dollars', type: 'bank', currency: 'USD' } as Account,
        ]}
        onNavigate={jest.fn()}
      />
    );
  });
  await act(async () =>
    tree.root
      .find((n) => n.props.accessibilityLabel === 'Set money aside' && typeof n.props.onPress === 'function')
      .props.onPress()
  );
  const shown = tree.root.findAllByType(Text).map((n) => [n.props.children].flat().join(''));
  expect(shown).toContain('Rupee goal');
  expect(shown).not.toContain('Dollar goal');
  await act(async () => tree.unmount());
});

describe('a goal that does not match its bill', () => {
  const bill = {
    id: 'annual',
    accountId: 'bank',
    amountMinor: 240000,
    nextRunDate: '2099-04-12',
    active: true,
  } as RecurringRule;
  const goal = {
    id: 'goal',
    name: 'Prepare: Car insurance for the family car and the scooter',
    archived: 0,
    reserved_amount_minor: 0,
    target_amount_minor: 200000,
    target_date: '2098-04-12',
  };
  const show = async (rule: RecurringRule = bill) => {
    let tree!: ReactTestRenderer;
    await act(async () => {
      tree = create(<AnnualBillPreparation rule={rule} accounts={[]} onNavigate={jest.fn()} />);
    });
    return tree;
  };
  const textOf = (tree: ReactTestRenderer) =>
    tree.root
      .findAllByType(Text)
      .map((n) => [n.props.children].flat().join(''))
      .join(' ');
  const matchButton = (tree: ReactTestRenderer) =>
    tree.root.findAll(
      (n) => n.props.title === 'Match the goal to this bill' && typeof n.props.onPress === 'function'
    );
  afterEach(() => {
    mockPrivacy.hideAmounts = false;
    jest.mocked(getAnnualBillGoal).mockImplementation(async () => null);
  });

  it('says what the goal is for and matches it once, even on a double tap', async () => {
    jest.mocked(getAnnualBillGoal).mockResolvedValue(goal);
    const tree = await show();
    expect(textOf(tree)).toContain(`The goal is for ₹2,000 by ${dayMonthYear('2098-04-12')}.`);
    const press = matchButton(tree)[0].props.onPress;
    jest.mocked(getAnnualBillGoal).mockResolvedValue({
      ...goal,
      target_amount_minor: 240000,
      target_date: '2099-04-12',
    });
    await act(async () => {
      press();
      press();
    });
    expect(matchGoalToAnnualBill).toHaveBeenCalledTimes(1);
    expect(matchButton(tree)).toHaveLength(0);
    await act(async () => tree.unmount());
  });

  it('shows why matching failed', async () => {
    jest.mocked(getAnnualBillGoal).mockResolvedValue(goal);
    jest.mocked(matchGoalToAnnualBill).mockRejectedValueOnce(new Error('Database is busy'));
    const tree = await show();
    await act(async () => matchButton(tree)[0].props.onPress());
    expect(textOf(tree)).toContain('Database is busy');
    expect(tree.root.findAll((n) => n.props.title === 'Retry').length).toBeGreaterThan(0);
    await act(async () => tree.unmount());
  });

  it('keeps the goal’s target hidden with amounts hidden', async () => {
    mockPrivacy.hideAmounts = true;
    jest.mocked(getAnnualBillGoal).mockResolvedValue(goal);
    const tree = await show();
    expect(textOf(tree)).toContain('The goal is for ₹••••');
    expect(textOf(tree)).not.toContain('₹2,000');
    await act(async () => tree.unmount());
  });

  it.each([
    ['a paused bill', { ...bill, active: false }, goal],
    ['an archived goal', bill, { ...goal, archived: 1 }],
    ['a goal in step', bill, { ...goal, target_amount_minor: 240000, target_date: '2099-04-12' }],
  ])('does not offer to match %s', async (_name, rule, linked) => {
    jest.mocked(getAnnualBillGoal).mockResolvedValue(linked);
    const tree = await show(rule);
    expect(matchButton(tree)).toHaveLength(0);
    await act(async () => tree.unmount());
  });
});
