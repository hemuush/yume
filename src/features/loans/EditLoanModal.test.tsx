/** Editing a loan to the bank's figures: what it says while typing, what it saves, and a failed save. Made-up figures. */
import { create, act, type ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';

const mockCorrect = jest.fn(async (..._a: unknown[]) => ({
  loanId: 'l1',
  previousName: 'HDFC',
  changeId: 'c',
}));
const mockPreview = jest.fn(async (..._a: unknown[]) => null as unknown);
jest.mock('@/db/loans', () => ({
  correctLoan: (...a: unknown[]) => mockCorrect(...a),
  previewLoanCorrection: (...a: unknown[]) => mockPreview(...a),
}));
jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/components/ModalSheet', () => ({
  ModalSheet: ({ children, footer }: { children: unknown; footer?: unknown }) =>
    require('react').createElement(require('react').Fragment, null, children, footer),
  SheetLink: (p: { label: string }) =>
    require('react').createElement(require('react-native').View, { testID: `link:${p.label}`, ...p }),
}));
jest.mock('@/components/AmountField', () => ({
  AmountField: (p: { label: string }) =>
    require('react').createElement(require('react-native').View, { testID: `amount:${p.label}`, ...p }),
}));
jest.mock('@/components/FormInput', () => ({
  FormInput: (p: { label: string }) =>
    require('react').createElement(require('react-native').View, { testID: `text:${p.label}`, ...p }),
}));
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => true }));

import { EditLoanModal } from './EditLoanModal';
import { PrimaryButton } from '@/components/PrimaryButton';
import type { Loan } from '@/types';

const loan = (over: Partial<Loan> = {}) =>
  ({
    id: 'l1',
    direction: 'borrowed',
    status: 'active',
    counterparty: 'HDFC',
    emiAmountMinor: 1_250_000,
    outstandingPrincipalMinor: 50_012_345,
    ...over,
  }) as Loan;
const EMI = 'amount:EMI, as per the bank';
const OWED = 'amount:Balance left, as per the bank';

let tree: ReactTestRenderer;
const onDone = jest.fn();
const render = (props: Partial<React.ComponentProps<typeof EditLoanModal>> = {}) =>
  act(async () => {
    tree = create(<EditLoanModal loan={loan()} onClose={jest.fn()} onDone={onDone} {...props} />);
  });
const type = (testID: string, text: string) =>
  act(async () => tree.root.findAllByProps({ testID })[0].props.onChangeText(text));
const said = () =>
  tree.root
    .findAllByType(Text)
    .map((t) => [t.props.children].flat(Infinity).join(''))
    .join(' | ');
const save = () => tree.root.findByType(PrimaryButton).props;

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
});
afterEach(() => {
  act(() => tree.unmount());
  jest.useRealTimers();
});

it('has nothing to save until something changes, and keeps untouched figures to the paisa', async () => {
  await render();
  expect(save().disabled).toBe(true);
  await type('text:Lender', 'HDFC Home');
  await act(async () => save().onPress());
  expect(mockCorrect).toHaveBeenCalledWith('l1', {
    counterparty: 'HDFC Home',
    emiMinor: 1_250_000,
    outstandingMinor: 50_012_345,
  });
  expect(mockPreview).not.toHaveBeenCalled();
  expect(onDone).toHaveBeenCalledTimes(1);
});

it('says what new figures mean, and warns when the EMI would never clear the balance', async () => {
  mockPreview.mockResolvedValueOnce({ remainingCount: 1, payoffDate: '2027-02-05' });
  await render();
  await type(OWED, '1000');
  await act(async () => jest.advanceTimersByTime(250));
  expect(said()).toContain('1 EMI left then, the last in Feb 2027.');
  mockPreview.mockResolvedValueOnce(null);
  await type(EMI, '10');
  await act(async () => jest.advanceTimersByTime(250));
  expect(said()).toContain('wouldn’t cover the interest');
  // An empty field is not a figure to judge.
  await type(EMI, '');
  await act(async () => jest.advanceTimersByTime(250));
  expect(said()).not.toContain('wouldn’t cover the interest');
  expect(mockPreview).toHaveBeenCalledTimes(2);
});

it('points out EMIs already due that the bank may have counted', async () => {
  await render({ dueCount: 2 });
  expect(said()).toContain(
    '2 EMIs already due aren’t recorded yet. If the bank has already counted them, record them first.'
  );
});

it('keeps what was typed when the save fails, and saves once for two taps', async () => {
  mockCorrect.mockRejectedValueOnce(new Error('Loan name is required'));
  await render();
  await type('text:Lender', '');
  await act(async () => {
    void save().onPress();
    await save().onPress();
  });
  expect(mockCorrect).toHaveBeenCalledTimes(1);
  expect(said()).toContain('Loan name is required');
  expect(onDone).not.toHaveBeenCalled();
  expect(save()).toMatchObject({ title: 'Save', disabled: false });
});

it('offers only the name of a closed loan, and speaks of the borrower on one you gave', async () => {
  await render({ loan: loan({ status: 'closed', direction: 'lent' }) });
  expect(tree.root.findAllByProps({ testID: 'text:Borrower' }).length).toBeGreaterThan(0);
  expect(tree.root.findAll((n) => String(n.props.testID).startsWith('amount:'))).toHaveLength(0);
});
