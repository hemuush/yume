import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Text } from '@/components/Text';
import { longMonth } from '@/lib/dateLabels';
import { TrendChart } from './TrendChart';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());

const trend = ['2024-01', '2024-02', '2024-03'].map((month, i) => ({
  month,
  label: month,
  totalMinor: 1000 * (i + 1),
}));

it('heads the picked month’s largest categories with that month, and only when there are some', () => {
  let tree!: ReactTestRenderer;
  const chart = (none: boolean) => (
    <TrendChart
      trend={trend}
      baseline={null}
      netWorthTrend={[]}
      fixedKind="spend"
      monthTop={(i) =>
        none ? [] : [{ categoryId: 'a', name: `Top ${i}`, color: '#336699', icon: 'home', totalMinor: 500 }]
      }
    />
  );
  const texts = () => tree.root.findAllByType(Text).map((t) => [t.props.children].flat(Infinity).join(''));
  act(() => {
    tree = create(chart(false));
  });
  try {
    expect(texts()).toEqual(expect.arrayContaining([`${longMonth('2024-03-01')}’s biggest`, 'Top 2']));
    act(() =>
      tree.root
        .findByProps({ testID: 'trend-touch', accessible: true })
        .props.onAccessibilityAction({ nativeEvent: { actionName: 'decrement' } })
    );
    expect(texts()).toEqual(expect.arrayContaining([`${longMonth('2024-02-01')}’s biggest`, 'Top 1']));
    act(() => tree.update(chart(true)));
    expect(texts().some((t) => t.endsWith('’s biggest'))).toBe(false);
  } finally {
    act(() => tree.unmount());
  }
});
