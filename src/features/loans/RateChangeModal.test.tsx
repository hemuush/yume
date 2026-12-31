/** Updating a floating loan's rate: validation, and the exact arguments handed to the database. */
import { create, act, ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';

jest.setTimeout(120000); // cold module loading is slow while the whole suite runs in parallel

const mockApplyRateChange = jest.fn(async (..._a: unknown[]) => undefined as unknown);

jest.mock('@/db/loans', () => ({ applyRateChange: (...a: unknown[]) => mockApplyRateChange(...a) }));
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('@/components/ModalSheet', () => ({
  ModalSheet: ({ children, footer }: { children: unknown; footer?: unknown }) =>
    require('react').createElement(require('react').Fragment, null, children, footer),
}));
jest.mock('@/components/AmountField', () => ({
  AmountField: (all: { error?: string | null }) => {
    const render = (p: { label: string }) =>
      require('react').createElement(require('react-native').View, { testID: 'rate', ...p });
    return require('@/test-support/withFieldError').withFieldError(all, render(all as never));
  },
}));
jest.mock('@/components/DateField', () => ({
  DateField: (p: { label: string }) =>
    require('react').createElement(require('react-native').View, { testID: 'date', ...p }),
}));
jest.mock('@/components/SheetTabs', () => ({
  SheetTabs: (p: { value: string }) =>
    require('react').createElement(require('react-native').View, { testID: 'mode', ...p }),
}));
jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());

import { RateChangeModal } from './RateChangeModal';
import { PrimaryButton } from '@/components/PrimaryButton';
import { calculateEmi } from '@/lib/loan';
import { formatMoney } from '@/lib/money';
import { toLocalIsoDate } from '@/lib/date';
import type { Loan, LoanPayment } from '@/types';

const loan = {
  id: 'l1',
  direction: 'borrowed',
  rateType: 'floating',
  interestRateAnnualBp: 950,
  outstandingPrincipalMinor: 1_200_000,
  emiAmountMinor: 120_000,
} as Loan;

const mounted: ReactTestRenderer[] = [];
const byId = (t: ReactTestRenderer, id: string) => t.root.findByProps({ testID: id });
const texts = (t: ReactTestRenderer) =>
  t.root.findAllByType(Text).map((n) => [].concat(n.props.children).join(''));

async function render(remainingMonths = 10) {
  const onDone = jest.fn();
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      <RateChangeModal loan={loan} remainingMonths={remainingMonths} onClose={jest.fn()} onDone={onDone} />
    );
  });
  mounted.push(tree);
  return { tree, onDone };
}
const press = async (t: ReactTestRenderer) =>
  act(async () => {
    await t.root.findByType(PrimaryButton).props.onPress();
  });

afterEach(() => {
  act(() => mounted.splice(0).forEach((t) => t.unmount()));
  mockApplyRateChange.mockClear();
  mockApplyRateChange.mockImplementation(async () => undefined);
});

describe('rate change', () => {
  it('starts from the current rate and today, keeping the EMI', async () => {
    const { tree } = await render();
    expect(byId(tree, 'rate').props.value).toBe('9.5');
    expect(byId(tree, 'date').props.value).toBe(toLocalIsoDate(new Date()));
    expect(byId(tree, 'mode').props.value).toBe('keepEmi');
    expect(texts(tree)).toContain('Current rate: 9.50%');
  });

  it('sends the new rate in basis points with the chosen date and mode', async () => {
    const { tree, onDone } = await render();
    await act(async () => byId(tree, 'rate').props.onChangeText('9.75'));
    await act(async () => byId(tree, 'date').props.onChange('2026-08-01'));
    await act(async () => byId(tree, 'mode').props.onChange('keepTenure'));
    await press(tree);
    expect(mockApplyRateChange).toHaveBeenCalledWith('l1', {
      newAnnualRateBp: 975,
      effectiveDate: '2026-08-01',
      mode: 'keepTenure',
    });
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it.each(['', 'abc', '-2'])('rejects an invalid rate (%s) without touching the database', async (typed) => {
    const { tree, onDone } = await render();
    await act(async () => byId(tree, 'rate').props.onChangeText(typed));
    await press(tree);
    expect(mockApplyRateChange).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
    expect(texts(tree)).toContain('Enter a valid interest rate');
  });

  it('rejects a rate above 100% a year without touching the database', async () => {
    const { tree, onDone } = await render();
    await act(async () => byId(tree, 'rate').props.onChangeText('101'));
    await press(tree);
    expect(mockApplyRateChange).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
    expect(texts(tree)).toContain('Interest rate can be at most 100% a year');
  });

  it('refuses the rate the loan already has, which would only add an empty line to its history', async () => {
    const { tree, onDone } = await render();
    await press(tree);
    expect(mockApplyRateChange).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
    expect(texts(tree)).toContain('That is the rate it has now');
  });

  it('previews the recalculated EMI when the tenure is kept', async () => {
    const { tree } = await render(10);
    await act(async () => byId(tree, 'rate').props.onChangeText('12'));
    await act(async () => byId(tree, 'mode').props.onChange('keepTenure'));
    const expected = formatMoney(calculateEmi(1_200_000, 1200, 10));
    expect(texts(tree).some((t) => t.includes(`New EMI would be ${expected}`))).toBe(true);
  });

  it('works out no new EMI for a blank rate, which is not 0%', async () => {
    const { tree } = await render(10);
    await act(async () => byId(tree, 'rate').props.onChangeText(''));
    await act(async () => byId(tree, 'mode').props.onChange('keepTenure'));
    expect(texts(tree).some((t) => t.includes('New EMI would be'))).toBe(false);
  });

  it('shows the failure and stays open when the database rejects', async () => {
    mockApplyRateChange.mockRejectedValueOnce(new Error('Loan is closed'));
    const { tree, onDone } = await render();
    await act(async () => byId(tree, 'rate').props.onChangeText('8'));
    await press(tree);
    expect(onDone).not.toHaveBeenCalled();
    expect(texts(tree)).toContain('Loan is closed');
    // The button is usable again for a retry.
    expect(tree.root.findByType(PrimaryButton).props.disabled).toBe(false);
  });

  it('asks for past EMIs to be recorded before a new rate, and offers to record one', async () => {
    const onRecordEmi = jest.fn();
    let tree!: ReactTestRenderer;
    await act(async () => {
      tree = create(
        <RateChangeModal
          loan={loan}
          remainingMonths={2}
          unpaid={[
            { status: 'pending', dueDate: '2026-02-05' } as LoanPayment,
            { status: 'pending', dueDate: '2026-03-05' } as LoanPayment,
          ]}
          onRecordEmi={onRecordEmi}
          onClose={jest.fn()}
          onDone={jest.fn()}
        />
      );
    });
    mounted.push(tree);
    await act(async () => byId(tree, 'date').props.onChange('2026-03-01'));
    await act(async () => byId(tree, 'rate').props.onChangeText('9.75'));
    const buttons = tree.root.findAllByType(PrimaryButton);
    await act(async () => {
      await buttons.find((b) => b.props.title === 'Update rate')!.props.onPress();
    });
    expect(mockApplyRateChange).not.toHaveBeenCalled();
    expect(texts(tree).some((t) => t.includes('isn’t recorded yet'))).toBe(true);
    await act(async () => buttons.find((b) => b.props.title === 'Record EMI')!.props.onPress());
    expect(onRecordEmi).toHaveBeenCalledTimes(1);
  });

  const missed = (n: number) =>
    Array.from(
      { length: n },
      (_, i) => ({ id: `m${i + 1}`, status: 'pending', dueDate: `2026-0${i + 1}-05` }) as LoanPayment
    );
  async function blocked(props: Partial<React.ComponentProps<typeof RateChangeModal>>) {
    let tree!: ReactTestRenderer;
    await act(async () => {
      tree = create(
        <RateChangeModal
          loan={loan}
          remainingMonths={9}
          unpaid={missed(3)}
          onClose={jest.fn()}
          onDone={jest.fn()}
          {...props}
        />
      );
    });
    mounted.push(tree);
    return tree;
  }
  const titles = (t: ReactTestRenderer) => t.root.findAllByType(PrimaryButton).map((b) => b.props.title);
  const tap = (t: ReactTestRenderer, title: string) =>
    act(async () => {
      await t.root
        .findAllByType(PrimaryButton)
        .find((b) => b.props.title === title)!
        .props.onPress();
    });

  it('offers to record all past EMIs together, only those due before the new rate’s date', async () => {
    const onRecordAll = jest.fn();
    const tree = await blocked({ onRecordEmi: jest.fn(), onRecordAll });
    expect(titles(tree)).toContain('Mark all 3 paid');
    await act(async () => byId(tree, 'date').props.onChange('2026-02-20'));
    await tap(tree, 'Mark all 2 paid');
    expect(onRecordAll.mock.calls[0][0].map((p: LoanPayment) => p.id)).toEqual(['m1', 'm2']);
    // One that is due on the day itself gets the new rate.
    await act(async () => byId(tree, 'date').props.onChange('2026-02-05'));
    expect(titles(tree)).toContain('Record EMI');
  });

  it('speaks of a loan you gave, and asks for an account when there is none to record in', async () => {
    const lent = await blocked({ loan: { ...loan, direction: 'lent' }, onRecordAll: jest.fn() });
    expect(titles(lent)).toContain('Record all 3');
    const onAddAccount = jest.fn();
    const none = await blocked({ onAddAccount });
    await tap(none, 'Add an account');
    expect(onAddAccount).toHaveBeenCalledTimes(1);
  });

  it('lets go of the message once the date is moved, and names the EMI the rate starts with', async () => {
    const tree = await blocked({});
    await tap(tree, 'Update rate');
    const told = () => texts(tree).filter((t) => t.includes('recorded yet'));
    expect(told().length).toBeGreaterThan(1);
    await act(async () => byId(tree, 'date').props.onChange('2026-01-02'));
    expect(told()).toHaveLength(0);
    expect(texts(tree).some((t) => t.includes('starts with the EMI due'))).toBe(true);
  });
});
