import { act, create } from 'react-test-renderer';
import { haptics } from '@/lib/haptics';
import type { ReportWindow } from '@/lib/period';
import { PeriodStepper } from './PeriodRow';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/lib/haptics', () => ({ haptics: { tap: jest.fn() } }));
jest.mock('@/theme/AccentContext', () => ({ useAccent: () => ({ accent: '#8FCBFF' }) }));

it('ticks as it opens the period types, like every other fold', () => {
  const toggle = jest.fn();
  const cursor: ReportWindow = { granularity: 'month', offset: 0 };
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(<PeriodStepper cursor={cursor} onChange={jest.fn()} expanded={false} onToggle={toggle} />);
  });
  const label = tree.root.find(
    (n) => n.props.accessibilityLabel === 'Choose period type' && typeof n.props.onPress === 'function'
  );
  act(() => label.props.onPress());
  expect(toggle).toHaveBeenCalledTimes(1);
  expect(haptics.tap).toHaveBeenCalledTimes(1);
  act(() => tree.unmount());
});
