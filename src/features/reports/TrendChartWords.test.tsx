import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Text } from '@/components/Text';
import { toLocalIsoDate } from '@/lib/date';
import { TrendChart } from './TrendChart';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/components/ModalSheet', () => ({
  ModalSheet: ({ visible, children }: { visible: boolean; children: React.ReactNode }) =>
    visible ? children : null,
}));

const textsOf = (tree: ReactTestRenderer) =>
  tree.root.findAllByType(Text).map((t) => [t.props.children].flat(Infinity).join(''));

it('calls a net worth that did not move unchanged, not "up ₹0"', () => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <TrendChart
        trend={[]}
        baseline={null}
        fixedKind="netWorth"
        netWorthTrend={['Jan', 'Feb', 'Mar'].map((label) => ({ label, netWorthMinor: 500000 }))}
      />
    );
  });
  try {
    expect(textsOf(tree)).toContain('unchanged on Feb');
    expect(textsOf(tree).some((t) => t.startsWith('up '))).toBe(false);
  } finally {
    act(() => tree.unmount());
  }
});

it('explains the forecast as the paler part of the bar it is drawn as', () => {
  const now = new Date();
  const trend = [2, 1, 0].map((back) => {
    const month = toLocalIsoDate(new Date(now.getFullYear(), now.getMonth() - back, 1)).slice(0, 7);
    return { month, label: month, totalMinor: 100000 };
  });
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <TrendChart
        trend={trend}
        baseline={100000}
        fixedKind="spend"
        netWorthTrend={[]}
        projectedMinor={200000}
      />
    );
  });
  try {
    act(() => tree.root.findByProps({ accessibilityLabel: 'How to read this chart' }).props.onPress());
    const how = textsOf(tree).join(' ');
    expect(how).toContain('The paler part of this month’s bar is where it is heading');
    expect(how).not.toContain('outline');
  } finally {
    act(() => tree.unmount());
  }
});
