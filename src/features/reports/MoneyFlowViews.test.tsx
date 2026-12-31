import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Text } from '@/components/Text';
import { MoneyFlow, type OverviewChart } from './MoneyFlow';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/components/ModalSheet', () => ({ ModalSheet: () => null }));
jest.mock('@/theme/PrivacyContext', () => ({ usePrivacy: () => ({ hideAmounts: false }) }));

const period = (incomeMinor: number, expenseMinor: number) => ({
  incomeMinor,
  expenseMinor,
  savingsContributionMinor: 0,
  netMinor: incomeMinor - expenseMinor,
  categoryBreakdown: [
    {
      categoryId: 'food',
      name: 'Food',
      totalMinor: expenseMinor,
      isSensitive: false,
      hasSubcategories: false,
      color: '#336699',
    },
  ],
  incomeBreakdown: [],
});

// The view is remembered, so whoever keeps Calendar must still reach what every view had: income, the sum and Compare.
it.each<OverviewChart>(['Pace', 'Calendar', 'Money flow'])(
  'keeps income, how Kept adds up and Compare in reach once each on the %s view',
  (chart) => {
    const onJump = jest.fn();
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(
        <MoneyFlow
          current={period(500000, 200000)}
          previous={period(400000, 100000)}
          inProgress={false}
          periodName="February"
          comparedTo="January"
          sameDays={false}
          onJump={onJump}
          onOpen={() => {}}
          preferredChart={chart}
          onChart={() => {}}
          timeline={<Text>The pace</Text>}
          calendar={<Text>The calendar</Text>}
        >
          {null}
        </MoneyFlow>
      );
    });
    try {
      const buttons = (label: string) =>
        tree.root.findAll(
          (n) =>
            typeof n.type !== 'string' &&
            typeof n.props.onPress === 'function' &&
            n.props.accessibilityLabel === label &&
            n.props.accessibilityRole === 'button'
        );
      for (const label of ['Explore income', 'Explore spending', 'Compare spending'])
        expect(buttons(label).length).toBeGreaterThan(0);
      expect(
        tree.root.findAll((n) => /^Kept, .*How it adds up$/.test(String(n.props.accessibilityLabel))).length
      ).toBeGreaterThan(0);
      const words = tree.root.findAllByType(Text).map((t) => [t.props.children].flat(Infinity).join(''));
      expect(words.filter((w) => w === 'Compare')).toHaveLength(1);
      act(() => buttons('Explore income')[0].props.onPress());
      expect(onJump).toHaveBeenCalledWith('income');
    } finally {
      act(() => tree.unmount());
    }
  }
);
