/** The Loans hero in each state: owing, all paid off, only lending, and loading. All figures are made up. */
import { Text } from 'react-native';
import { create, act, ReactTestRenderer, ReactTestInstance } from 'react-test-renderer';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/components/CountUpAmount', () => {
  const { Text: RNText } = jest.requireActual('react-native');
  const { formatMoney } = jest.requireActual('@/lib/money');
  return { CountUpAmount: ({ minor }: { minor: number }) => <RNText>{formatMoney(minor)}</RNText> };
});

import { LoansHero } from './LoansHero';
import type { LoanTotals } from './loanTotals';

const totals = (over: Partial<LoanTotals> = {}): LoanTotals => ({
  youOweMinor: 9000000,
  owedToYouMinor: 0,
  emiPerMonthMinor: 250000,
  interestLeftMinor: 1200000,
  debtFreeDate: '2045-01-05',
  repaidFraction: 0.02,
  activeCount: 2,
  closedCount: 0,
  ...over,
});

const flat = (n: ReactTestInstance | string): string =>
  typeof n === 'string' ? n : n.children.map(flat).join('');
const texts = (tree: ReactTestRenderer) => tree.root.findAllByType(Text).map(flat);

function render(t: LoanTotals, loading = false) {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <LoansHero totals={t} shares={[{ id: 'a', fraction: 1 }]} hues={{ a: '#FFE3D6' }} loading={loading} />
    );
  });
  return tree;
}

afterAll(() => new Promise((resolve) => setTimeout(resolve, 800)));

describe('LoansHero next payment', () => {
  it('ends in a strip that pays the loan due first, alongside the monthly commitment', () => {
    const onPay = jest.fn();
    const next = {
      loan: { id: 'a', counterparty: 'Sample Bank' } as never,
      dueDate: '2020-01-05',
      emiMinor: 180700,
    };
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(
        <LoansHero
          totals={totals()}
          shares={[{ id: 'a', fraction: 1 }]}
          segments={[{ id: 'a', principalMinor: 1000, repaidFraction: 0.5 }]}
          next={next}
          onPay={onPay}
          hues={{ a: '#FFE3D6' }}
        />
      );
    });
    const shown = texts(tree);
    expect(shown.some((t) => t.startsWith('Overdue'))).toBe(true);
    expect(shown.some((t) => t.startsWith('Sample Bank ·'))).toBe(true);
    expect(shown).toContain('EMIs a month');
    act(() => tree.root.findByProps({ accessibilityLabel: 'Pay next EMI for Sample Bank' }).props.onPress());
    expect(onPay).toHaveBeenCalledWith(next.loan);
  });
});

describe('LoansHero', () => {
  it('shows the debt, the debt-free month and the repaid share while you owe', () => {
    const shown = texts(render(totals()));
    expect(shown).toEqual(expect.arrayContaining(['You owe', '₹90,000', 'Debt-free Jan 2045']));
    expect(shown.some((t) => t.includes('2%') && t.includes('repaid'))).toBe(true);
    expect(shown).toEqual(expect.arrayContaining(['EMIs a month', '₹2,500', 'Interest to go', '₹12,000']));
  });

  it('has no explainer line under the share bar', () => {
    expect(texts(render(totals())).some((t) => t.includes('the bar shows'))).toBe(false);
  });

  it('says everything is paid off once nothing is owed or lent', () => {
    const shown = texts(
      render(totals({ youOweMinor: 0, debtFreeDate: null, activeCount: 0, closedCount: 3 }))
    );
    expect(shown).toEqual(expect.arrayContaining(['Debt-free', 'Everything is paid off', '3 loans closed']));
    expect(shown).not.toContain('You owe');
  });

  it('shows money owed to you when you only lend', () => {
    const shown = texts(
      render(totals({ youOweMinor: 0, owedToYouMinor: 500000, debtFreeDate: null, activeCount: 1 }))
    );
    expect(shown).toEqual(expect.arrayContaining(['Owed to you', '₹5,000', 'Active loan', '1']));
  });

  it('shows a skeleton and none of the figures while loading', () => {
    const shown = texts(render(totals(), true));
    expect(shown).not.toContain('You owe');
  });

  it('keeps the payoff timeline behind a disclosure and reveals every loan on demand', () => {
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(
        <LoansHero
          totals={totals()}
          shares={[{ id: 'a', fraction: 1 }]}
          hues={{ a: '#FFE3D6' }}
          timeline={{
            rows: [
              { id: 'b', name: 'Car loan', endDate: '2028-06-05', fraction: 0.15 },
              { id: 'a', name: 'Home loan', endDate: '2045-01-05', fraction: 1 },
            ],
            midYear: 2035,
            endYear: 2045,
          }}
        />
      );
    });
    expect(texts(tree)).not.toContain('Car loan');
    const disclosure = tree.root.findAll(
      (n) => n.props.accessibilityLabel === 'Payoff timeline' && typeof n.props.onPress === 'function'
    )[0];
    expect(disclosure.props.accessibilityState.expanded).toBe(false);
    act(() => disclosure.props.onPress());
    const shown = texts(tree);
    expect(shown).toEqual(
      expect.arrayContaining(['Car loan', 'Jun 2028', 'Home loan', 'Now', '2035', 'Debt-free 2045'])
    );
    // It leaves the tree once it has glided shut.
    jest.useFakeTimers();
    try {
      act(() => disclosure.props.onPress());
      act(() => jest.advanceTimersByTime(1000));
      expect(texts(tree)).not.toContain('Car loan');
    } finally {
      jest.useRealTimers();
    }
  });

  it('keeps the split bar when a loan you owe on has no end date to put on the timeline', () => {
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(
        <LoansHero
          totals={totals()}
          shares={[
            { id: 'a', fraction: 0.8 },
            { id: 'p', fraction: 0.2 },
          ]}
          hues={{ a: '#FFE3D6', p: '#FBF0CE' }}
          timeline={{
            rows: [{ id: 'a', name: 'Home loan', endDate: '2045-01-05', fraction: 1 }],
            midYear: 2035,
            endYear: 2045,
          }}
        />
      );
    });
    expect(texts(tree)).not.toContain('Debt-free 2045');
  });
});
