/** The Loans screen's loan shapes: a card with a Pay pill, and a slim row without one. All figures are made up. */
import { Text } from 'react-native';
import { create, act, ReactTestRenderer } from 'react-test-renderer';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/components/CountUpAmount', () => {
  const { Text: RNText } = jest.requireActual('react-native');
  const { formatMoney } = jest.requireActual('@/lib/money');
  return { CountUpAmount: ({ minor }: { minor: number }) => <RNText>{formatMoney(minor)}</RNText> };
});

import { LoanTile } from './LoanTile';
import { formatMoney } from '@/lib/money';
import type { Loan } from '@/types';
import type { LoanProgress } from '@/db/loans';

const loan = (over: Partial<Loan> = {}): Loan =>
  ({
    id: 'l1',
    direction: 'borrowed',
    counterparty: 'Sample Bank',
    principalMinor: 10000000,
    interestRateAnnualBp: 900,
    emiAmountMinor: 180700,
    outstandingPrincipalMinor: 7500000,
    status: 'active',
    nextDueDate: '2099-01-05',
    ...over,
  }) as Loan;
const progress: LoanProgress = {
  loanId: 'l1',
  paidCount: 5,
  totalCount: 36,
  nextDueDate: '2099-01-05',
  nextEmiMinor: 180700,
  lastDueDate: '2101-04-05',
  pendingInterestMinor: 0,
};

function render(
  variant: 'card' | 'row',
  l = loan(),
  p: LoanProgress | undefined = progress,
  onPay = jest.fn()
) {
  const onPress = jest.fn();
  let r!: ReactTestRenderer;
  act(() => {
    r = create(
      <LoanTile loan={l} hue="#FBF0CE" progress={p} variant={variant} onPress={onPress} onPay={onPay} />
    );
  });
  const text = r.root.findAllByType(Text).map((t) => [t.props.children].flat(Infinity).join(''));
  return { r, text, onPress, onPay };
}

describe('LoanTile', () => {
  it('card: name, rate and repaid share, what is left, the next EMI and a Pay pill', () => {
    const { text, r, onPay } = render('card');
    expect(text).toEqual(expect.arrayContaining(['Sample Bank', formatMoney(7500000), 'Pay']));
    expect(text.some((t) => t.includes('9.0%') && t.includes('25% repaid'))).toBe(true);
    expect(text.some((t) => t.startsWith(`EMI ${formatMoney(180700)}`) && t.endsWith('5/36'))).toBe(true);
    act(() => r.root.findByProps({ accessibilityLabel: 'Pay next EMI for Sample Bank' }).props.onPress());
    expect(onPay).toHaveBeenCalled();
  });

  it('stays at 99% while anything is still owed', () => {
    const nearly = loan({ outstandingPrincipalMinor: 20000 });
    expect(render('card', nearly).text.some((t) => t.includes('99% repaid'))).toBe(true);
    expect(render('row', nearly).text.some((t) => t.includes('99% paid'))).toBe(true);
  });

  it('card: a late EMI says how late, and a lent loan offers Received', () => {
    const late = render('card', loan({ nextDueDate: '2020-01-05' }), {
      ...progress,
      nextDueDate: '2020-01-05',
    });
    expect(late.text.some((t) => t.startsWith('Overdue'))).toBe(true);
    const lent = render('card', loan({ direction: 'lent' }));
    expect(lent.text).toContain('Received');
    expect(lent.text.some((t) => t.startsWith('Lent'))).toBe(true);
  });

  it('row: one slim line with no Pay pill that opens the loan', () => {
    const { text, r, onPress } = render('row');
    expect(text).toEqual(expect.arrayContaining(['Sample Bank', formatMoney(7500000)]));
    expect(text).not.toContain('Pay');
    act(() => r.root.findByProps({ accessibilityHint: 'Opens loan details' }).props.onPress());
    expect(onPress).toHaveBeenCalled();
  });
});
