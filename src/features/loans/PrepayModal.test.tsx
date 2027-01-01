/** The prepayment guard compares on the same whole-rupee basis the sheet displays. */
import { create, act, ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';
import type { PrepaymentSummary } from '@/db/loans';

const mockApply = jest.fn(async (..._a: unknown[]) => ({
  interestSavedMinor: 0,
  monthsShaved: 0,
  oldRemainingCount: 10,
  newRemainingCount: 10,
  oldPayoffDate: '2027-01-01',
  newPayoffDate: '2027-01-01',
}));
const mockPreview = jest.fn(
  async (..._a: unknown[]): Promise<(PrepaymentSummary & { neverPaysOff: boolean }) | null> => null
);

jest.mock('@/db/loans', () => ({
  applyPrepayment: (...a: unknown[]) => mockApply(...a),
  previewPrepayment: (...a: unknown[]) => mockPreview(...a),
}));
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('@/components/ModalSheet', () => ({
  ModalSheet: ({ children, footer }: { children: unknown; footer?: unknown }) =>
    require('react').createElement(require('react').Fragment, null, children, footer),
}));
jest.mock('@/components/AmountField', () => ({
  AmountField: (all: { error?: string | null }) => {
    const render = ({ label, onChangeText }: { label: string; onChangeText: (v: string) => void }) =>
      require('react').createElement(require('react-native').View, { testID: label, onChangeText });
    return require('@/test-support/withFieldError').withFieldError(all, render(all as never));
  },
}));
jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());

jest.mock('@/components/DateField', () => ({
  DateField: (p: { label: string; value: string; onChange: (iso: string) => void }) =>
    require('react').createElement(require('react-native').View, { testID: p.label, ...p }),
}));

// Confirm dialogs are answered with their action button.
jest.mock('@/components/AppDialog', () => ({
  showAlert: (_t: string, _m: string, buttons?: { onPress?: () => void }[]) => buttons?.[1]?.onPress?.(),
}));

import { PrepayModal } from './PrepayModal';
import { PrimaryButton } from '@/components/PrimaryButton';
import type { Account, Loan } from '@/types';

const loan = (outstandingPrincipalMinor: number) =>
  ({ id: 'l1', direction: 'borrowed', outstandingPrincipalMinor }) as Loan;
const account = { id: 'a1', name: 'Main', currency: 'USD' } as Account;

const mounted: ReactTestRenderer[] = [];

async function submit(outstanding: number, typed: string) {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      <PrepayModal
        loan={loan(outstanding)}
        account={account}
        categoryId="c1"
        onClose={jest.fn()}
        onDone={jest.fn()}
      />
    );
  });
  mounted.push(tree);
  await act(async () => tree.root.findByProps({ testID: 'Amount' }).props.onChangeText(typed));
  await act(async () => {
    await tree.root.findByType(PrimaryButton).props.onPress();
  });
  return tree;
}
const texts = (t: ReactTestRenderer) =>
  t.root.findAllByType(Text).map((n) => [].concat(n.props.children).join(''));

// Unmounting cancels the debounced preview so it can't fire after the test ends.
afterEach(() => {
  act(() => mounted.splice(0).forEach((t) => t.unmount()));
});

beforeEach(() => {
  mockApply.mockClear();
  mockPreview.mockClear();
});

it('records the prepayment on the day picked', async () => {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      <PrepayModal
        loan={loan(500_000)}
        account={account}
        categoryId="c1"
        onClose={jest.fn()}
        onDone={jest.fn()}
      />
    );
  });
  mounted.push(tree);
  await act(async () => tree.root.findAllByProps({ testID: 'Paid on' })[0].props.onChange('2026-01-20'));
  await act(async () => tree.root.findByProps({ testID: 'Amount' }).props.onChangeText('1000'));
  await act(async () => tree.root.findByType(PrimaryButton).props.onPress());
  expect(mockApply).toHaveBeenCalledWith(
    'l1',
    expect.objectContaining({ amountMinor: 100_000, date: '2026-01-20' })
  );
});

describe('prepay guard', () => {
  it('clears the earlier preview while a changed amount waits for its own calculation', async () => {
    jest.useFakeTimers();
    try {
      mockPreview.mockResolvedValueOnce({
        interestSavedMinor: 10000,
        monthsShaved: 1,
        oldRemainingCount: 10,
        newRemainingCount: 9,
        oldPayoffDate: '2027-01-01',
        newPayoffDate: '2026-12-01',
        neverPaysOff: false,
      });
      const tree = await submit(100000, '');
      act(() => tree.root.findByProps({ testID: 'Amount' }).props.onChangeText('100'));
      await act(async () => jest.advanceTimersByTime(250));
      expect(texts(tree)).toContain('If you prepay this');
      act(() => tree.root.findByProps({ testID: 'Amount' }).props.onChangeText('200'));
      expect(texts(tree)).not.toContain('If you prepay this');
    } finally {
      jest.useRealTimers();
    }
  });
  it('previews nothing for more than is owed, and reads the crossed-out date as what it was', async () => {
    jest.useFakeTimers();
    try {
      mockPreview.mockResolvedValue({
        interestSavedMinor: 10000,
        monthsShaved: 1,
        oldRemainingCount: 10,
        newRemainingCount: 9,
        oldPayoffDate: '2027-01-01',
        newPayoffDate: '2026-12-01',
        neverPaysOff: false,
      });
      const tree = await submit(100000, '');
      act(() => tree.root.findByProps({ testID: 'Amount' }).props.onChangeText('1001'));
      await act(async () => jest.advanceTimersByTime(250));
      expect(mockPreview).not.toHaveBeenCalled();
      act(() => tree.root.findByProps({ testID: 'Amount' }).props.onChangeText('1000'));
      await act(async () => jest.advanceTimersByTime(250));
      expect(
        tree.root.findAll((n) => /^Loan ends: .*2026, was .*2027$/.test(n.props.accessibilityLabel ?? ''))
      ).not.toHaveLength(0);
    } finally {
      mockPreview.mockImplementation(async () => null);
      jest.useRealTimers();
    }
  });
  it('accepts the balance as displayed when it rounds down, leaving no paise behind', async () => {
    await submit(100_040, '1000'); // owes 1,000.40, shown as 1,000
    expect(mockApply).toHaveBeenCalledWith('l1', expect.objectContaining({ amountMinor: 100_040 }));
  });

  it('accepts the balance as displayed when it rounds up, paying off exactly what is owed', async () => {
    await submit(100_060, '1001'); // owes 1,000.60, shown as 1,001
    expect(mockApply).toHaveBeenCalledWith('l1', expect.objectContaining({ amountMinor: 100_060 }));
  });

  it('rejects more than the displayed balance with an inline error', async () => {
    const tree = await submit(100_060, '1002');
    expect(mockApply).not.toHaveBeenCalled();
    expect(texts(tree).some((t) => t.includes('Amount can’t exceed the outstanding balance'))).toBe(true);
  });

  it('rejects an empty amount', async () => {
    const tree = await submit(100_000, '');
    expect(mockApply).not.toHaveBeenCalled();
    expect(texts(tree)).toContain('Enter a valid amount');
  });
});

it('shows a closed loan and interest savings together without another payment action', async () => {
  mockApply.mockResolvedValueOnce({
    interestSavedMinor: 120000,
    monthsShaved: 10,
    oldRemainingCount: 10,
    newRemainingCount: 0,
    oldPayoffDate: '2027-01-01',
    newPayoffDate: '2026-10-11',
  });
  const tree = await submit(100000, '1000');
  expect(texts(tree)).toContain('Loan closed');
  expect(texts(tree)).toContain('Interest saved');
  expect(tree.root.findAllByType(PrimaryButton).map((node) => node.props.title)).toEqual(['Done']);
});

it('records only one prepayment when two presses arrive before rendering disables the button', async () => {
  const tree = await submit(100000, '');
  act(() => tree.root.findByProps({ testID: 'Amount' }).props.onChangeText('1000'));
  const save = tree.root.findByType(PrimaryButton).props.onPress;
  let finish!: (value: Awaited<ReturnType<typeof mockApply>>) => void;
  mockApply.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      })
  );
  let first!: Promise<void>;
  let second!: Promise<void>;
  await act(async () => {
    first = save();
    second = save();
    expect(mockApply).toHaveBeenCalledTimes(1);
    finish({
      interestSavedMinor: 0,
      monthsShaved: 10,
      oldRemainingCount: 10,
      newRemainingCount: 0,
      oldPayoffDate: '2027-01-01',
      newPayoffDate: '2026-10-11',
    });
    await Promise.all([first, second]);
  });
  expect(mockApply).toHaveBeenCalledTimes(1);
});

it.each(['-1', 'abc'])(
  'rejects an invalid prepayment fee (%s) instead of silently dropping it',
  async (fee) => {
    const tree = await submit(100000, '');
    act(() => {
      tree.root.findByProps({ testID: 'Amount' }).props.onChangeText('1000');
      tree.root.findByProps({ testID: 'Prepayment charge, if any (%)' }).props.onChangeText(fee);
    });
    await act(async () => {
      await tree.root.findByType(PrimaryButton).props.onPress();
    });
    expect(mockApply).not.toHaveBeenCalled();
    expect(texts(tree)).toContain('Enter the charge as a percentage, or leave it blank');
  }
);

it('lets a loan that starts later be prepaid today, and one that started be dated back to then', async () => {
  const minDate = async (startDate: string) => {
    let tree!: ReactTestRenderer;
    await act(async () => {
      tree = create(
        <PrepayModal
          loan={{ ...loan(500_000), startDate }}
          account={account}
          categoryId="c1"
          onClose={jest.fn()}
          onDone={jest.fn()}
        />
      );
    });
    mounted.push(tree);
    return tree.root.findAllByProps({ testID: 'Paid on' })[0].props;
  };
  const later = await minDate('2999-01-01');
  expect(later.minDate).toBe(later.maxDate);
  expect((await minDate('2020-02-29')).minDate).toBe('2020-02-29');
});

it('keeps the form and says why when the prepayment can’t be saved', async () => {
  mockApply.mockRejectedValueOnce(new Error('Record the EMI due 1 Dec first.'));
  const tree = await submit(500_000, '1000');
  expect(texts(tree)).toContain('Record the EMI due 1 Dec first');
  expect(tree.root.findByType(PrimaryButton).props).toMatchObject({
    title: 'Apply prepayment',
    disabled: false,
  });
});
