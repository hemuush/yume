/** The Loans screen's loan shapes: a slim row for one you owe, a card for one you lent. All figures are made up. */
import { StyleSheet, Text } from 'react-native';
import { create, act, ReactTestRenderer } from 'react-test-renderer';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/components/CountUpAmount', () => {
  const { Text: RNText } = jest.requireActual('react-native');
  const { formatMoney } = jest.requireActual('@/lib/money');
  return { CountUpAmount: ({ minor }: { minor: number }) => <RNText>{formatMoney(minor)}</RNText> };
});

import { LoanTile } from './LoanTile';
import { theme } from '@/constants/theme';
import { addDaysToIsoDate, toLocalIsoDate } from '@/lib/date';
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

function render(l = loan(), p: LoanProgress | undefined = progress, onPay = jest.fn()) {
  const onPress = jest.fn();
  let r!: ReactTestRenderer;
  act(() => {
    r = create(<LoanTile loan={l} progress={p} onPress={onPress} onPay={onPay} />);
  });
  const text = r.root.findAllByType(Text).map((t) => [t.props.children].flat(Infinity).join(''));
  return { r, text, onPress, onPay };
}

const lent = (over: Partial<Loan> = {}) => loan({ direction: 'lent', ...over });

describe('LoanTile', () => {
  it('lent: name, repaid share, what is left, the next payment and a Received pill', () => {
    const { text, r, onPay } = render(lent());
    expect(text).toEqual(
      expect.arrayContaining(['Sample Bank', '25% repaid', formatMoney(7500000), 'Received'])
    );
    expect(text.some((t) => t.startsWith(`Next ${formatMoney(180700)}`))).toBe(true);
    act(() =>
      r.root.findByProps({ accessibilityLabel: 'Mark received next EMI for Sample Bank' }).props.onPress()
    );
    expect(onPay).toHaveBeenCalled();
  });

  it('stays at 99% while anything is still owed', () => {
    expect(render(lent({ outstandingPrincipalMinor: 20000 })).text).toContain('99% repaid');
    expect(render(loan({ outstandingPrincipalMinor: 20000 })).text).toContain('5/36 paid · 99% repaid');
  });

  it('borrowed: a late EMI says how late and offers Pay', () => {
    const late = render(loan(), { ...progress, nextDueDate: '2020-01-05' });
    expect(late.text.some((t) => t.startsWith('Overdue'))).toBe(true);
    act(() =>
      late.r.root.findByProps({ accessibilityLabel: 'Pay next EMI for Sample Bank' }).props.onPress()
    );
    expect(late.onPay).toHaveBeenCalled();
  });

  it('borrowed: due today is as red as late, tomorrow is amber', () => {
    const color = (dueDate: string, word: string) => {
      const { r } = render(loan(), { ...progress, nextDueDate: dueDate });
      const foot = r.root.findAllByType(Text).find((t) => String(t.props.children).includes(word))!;
      return StyleSheet.flatten(foot.props.style).color;
    };
    const today = toLocalIsoDate(new Date());
    expect(color(today, 'today')).toBe(theme.colors.expenseText);
    expect(color(addDaysToIsoDate(today, 1), 'tomorrow')).toBe(theme.colors.warnInk);
  });

  it('borrowed and on schedule: one slim line with no Pay pill that opens the loan', () => {
    const { text, r, onPress } = render();
    expect(text).toEqual(expect.arrayContaining(['Sample Bank', formatMoney(7500000)]));
    expect(text.some((t) => t.startsWith(`EMI ${formatMoney(180700)}`))).toBe(true);
    expect(text.some((t) => t.startsWith('5/36 paid · '))).toBe(true);
    expect(text).not.toContain('Pay');
    act(() => r.root.findByProps({ accessibilityHint: 'Opens loan details' }).props.onPress());
    expect(onPress).toHaveBeenCalled();
  });
});
