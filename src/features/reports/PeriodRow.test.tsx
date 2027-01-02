import { act, create } from 'react-test-renderer';
import { haptics } from '@/lib/haptics';
import { ActionSheet } from '@/components/ActionSheet';
import type { ReportWindow } from '@/lib/period';
import { PeriodTypeButton } from './PeriodRow';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/lib/haptics', () => ({ haptics: { tap: jest.fn() } }));
jest.mock('@/theme/AccentContext', () => ({ useAccent: () => ({ accent: '#8FCBFF' }) }));
jest.mock('@/components/ActionSheet', () => ({ ActionSheet: () => null }));
jest.mock('./RangeSheet', () => ({ RangeSheet: () => null }));

it('names the period type, and changes it from its list', () => {
  const onChange = jest.fn();
  const cursor: ReportWindow = { granularity: 'month', offset: -2 };
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(<PeriodTypeButton cursor={cursor} onChange={onChange} />);
  });
  const button = tree.root.find(
    (n) =>
      n.props.accessibilityLabel === 'Period type: Month. Change' && typeof n.props.onPress === 'function'
  );
  act(() => button.props.onPress());
  expect(haptics.tap).toHaveBeenCalledTimes(1);
  const list = tree.root.findByType(ActionSheet);
  expect(list.props.visible).toBe(true);
  act(() => list.props.items.find((item: { key: string }) => item.key === 'year').onPress());
  expect(onChange).toHaveBeenCalledWith({ granularity: 'year', offset: 0 });
  act(() => tree.unmount());
});
