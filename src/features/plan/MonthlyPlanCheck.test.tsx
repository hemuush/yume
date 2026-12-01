import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';
import { MonthlyPlanCheck } from './MonthlyPlanCheck';
import { getSavingsContribution } from '@/db/reports';
import { getMonthlyPlanIncome, setMonthlyPlanIncome } from '@/db/monthlyPlan';
import { PrimaryButton } from '@/components/PrimaryButton';
import { AmountField } from '@/components/AmountField';
import { formatMoney } from '@/lib/money';
jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/components/ModalSheet', () => ({
  ModalSheet: ({
    children,
    footer,
    visible,
  }: {
    children: React.ReactNode;
    footer: React.ReactNode;
    visible: boolean;
  }) =>
    visible ? (
      <>
        {children}
        {footer}
      </>
    ) : null,
}));
jest.mock('@/db/reports', () => ({ getSavingsContribution: jest.fn() }));
jest.mock('@/db/monthlyPlan', () => ({ getMonthlyPlanIncome: jest.fn(), setMonthlyPlanIncome: jest.fn() }));
jest.mock('@/theme/AccentContext', () => ({ useAccent: () => ({ accent: '#8FCBFF' }) }));
const input = {
  categories: [],
  accounts: [],
  rules: [],
  budgets: [],
  goals: [],
  loans: [],
  today: '2026-10-20',
};
let tree: ReactTestRenderer;
const text = () =>
  tree.root
    .findAllByType(Text)
    .map((n) => n.props.children)
    .flat(Infinity)
    .join('');
const pressIncome = () =>
  tree.root
    .findAll((n) => n.props.accessibilityLabel === 'Edit expected income' && n.props.onPress)[0]
    .props.onPress();
const button = (title: string) =>
  tree.root.findAllByType(PrimaryButton).find((n) => n.props.title === title)!;
beforeEach(() => jest.mocked(getSavingsContribution).mockResolvedValue(0));
afterEach(() => {
  act(() => tree?.unmount());
  jest.resetAllMocks();
});
it.each(['-50', 'invalid', '999999999999999999'])(
  'rejects invalid income %s without silently saving zero',
  async (value) => {
    (getMonthlyPlanIncome as jest.Mock).mockResolvedValue(null);
    (setMonthlyPlanIncome as jest.Mock).mockImplementation(async (_currency: string, amount: number) => {
      if (!Number.isSafeInteger(amount) || amount < 0) throw new Error('Enter a valid monthly income.');
    });
    await act(async () => {
      tree = create(<MonthlyPlanCheck input={input} currency="INR" hidden={false} />);
    });
    act(() => pressIncome());
    act(() => tree.root.findByType(AmountField).props.onChangeText(value));
    await act(async () => button('Save estimate').props.onPress());
    expect((setMonthlyPlanIncome as jest.Mock).mock.calls[0][1]).not.toBe(0);
    expect(text()).toContain('Enter a valid monthly income.');
    expect(button('Save estimate')).toBeDefined();
  }
);
it('allows an explicit zero income estimate', async () => {
  (getMonthlyPlanIncome as jest.Mock).mockResolvedValue(null);
  (setMonthlyPlanIncome as jest.Mock).mockResolvedValue(undefined);
  await act(async () => {
    tree = create(<MonthlyPlanCheck input={input} currency="INR" hidden={false} />);
  });
  act(() => pressIncome());
  act(() => tree.root.findByType(AmountField).props.onChangeText('0'));
  await act(async () => button('Save estimate').props.onPress());
  expect(setMonthlyPlanIncome).toHaveBeenCalledWith('INR', 0);
});
it('reloads the estimate after restore even when currency stays unchanged', async () => {
  (getMonthlyPlanIncome as jest.Mock).mockResolvedValueOnce(10000).mockResolvedValueOnce(20000);
  await act(async () => {
    tree = create(<MonthlyPlanCheck input={input} currency="INR" hidden={false} refreshToken={{}} />);
  });
  expect(text()).toContain(formatMoney(10000, 'INR'));
  await act(async () =>
    tree.update(<MonthlyPlanCheck input={input} currency="INR" hidden={false} refreshToken={{}} />)
  );
  expect(getMonthlyPlanIncome).toHaveBeenCalledTimes(2);
  expect(text()).toContain(formatMoney(20000, 'INR'));
});

it('does not let a completed old save overwrite a restored estimate', async () => {
  let resolve!: () => void;
  (getMonthlyPlanIncome as jest.Mock).mockResolvedValueOnce(10000).mockResolvedValueOnce(20000);
  (setMonthlyPlanIncome as jest.Mock).mockReturnValue(
    new Promise<void>((r) => {
      resolve = r;
    })
  );
  await act(async () => {
    tree = create(<MonthlyPlanCheck input={input} currency="INR" hidden={false} refreshToken={{}} />);
  });
  act(() => pressIncome());
  act(() => tree.root.findByType(AmountField).props.onChangeText('150'));
  let pending!: Promise<void>;
  act(() => {
    pending = button('Save estimate').props.onPress();
  });
  await act(async () =>
    tree.update(<MonthlyPlanCheck input={input} currency="INR" hidden={false} refreshToken={{}} />)
  );
  await act(async () => {
    resolve();
    await pending;
  });
  expect(text()).toContain(formatMoney(20000, 'INR'));
  expect(text()).not.toContain(formatMoney(15000, 'INR'));
});

it('leads with what is left to plan and the income link, and says when it is over', async () => {
  (getMonthlyPlanIncome as jest.Mock).mockResolvedValue(10000);
  jest.mocked(getSavingsContribution).mockResolvedValue(2500000);
  await act(async () => {
    tree = create(<MonthlyPlanCheck input={input} currency="INR" hidden={false} />);
  });
  expect(text()).toContain('Left to plan this month');
  expect(text()).toContain('Expected income');
  expect(text()).toContain(formatMoney(10000, 'INR'));
  expect(text()).toContain('Spending');
  expect(text()).toContain('Planned savings');
  expect(text()).toContain('Saved this month' + formatMoney(2500000, 'INR'));
  expect(getSavingsContribution).toHaveBeenCalledWith({ start: '2026-10-01', end: '2026-10-31' }, 'INR');
  await act(async () => {
    tree.update(
      <MonthlyPlanCheck
        input={{
          ...input,
          budgets: [{ categoryId: 'c', limitMinor: 50000 }],
          categories: [{ id: 'c', name: 'Food', kind: 'expense', parentId: null } as never],
        }}
        currency="INR"
        hidden={false}
      />
    );
  });
  expect(text()).toContain('Over expected income');
});

describe('goals left out of the estimate', () => {
  const note = () =>
    tree.root
      .findAllByType(Text)
      .map((node) => [node.props.children].flat(Infinity).join(''))
      .find((value) => /^\d+ unfinished or overdue /.test(value));
  const goal = (id: string) => ({
    id,
    name: id,
    archived: false,
    currentAmountMinor: 0,
    targetAmountMinor: 100000,
    targetDate: null,
    createdAt: '2026-10-01 00:00:00',
    linkedAccountId: null,
    tracksAccount: false,
  });
  async function show(goals: object[]) {
    (getMonthlyPlanIncome as jest.Mock).mockResolvedValue(null);
    await act(async () => {
      tree = create(
        <MonthlyPlanCheck
          refreshToken={{}}
          currency="INR"
          hidden={false}
          input={{ ...input, goals: goals as never }}
        />
      );
    });
  }

  it('agrees with its count: one goal "has" and "is" left out, several "have" and "are"', async () => {
    await show([goal('a')]);
    expect(note()).toBe('1 unfinished or overdue goal has no usable monthly target and is excluded.');
    act(() => tree.unmount());
    await show([goal('a'), goal('b')]);
    expect(note()).toBe('2 unfinished or overdue goals have no usable monthly target and are excluded.');
  });
});
