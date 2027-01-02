import { create, act } from 'react-test-renderer';
import { router } from 'expo-router';
import { ReportsHeader } from './ReportsHeader';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true } }));
jest.mock('./PeriodRow', () => ({ PeriodTypeButton: () => null, PeriodStepper: () => null }));
jest.mock('@/theme/AccentContext', () => ({
  useAccent: () => ({ accent: '#8FCBFF', secondary: '#8FE8C8', onAccent: '#12130F' }),
}));

it('opens Export from an icon in the header, on the period shown', () => {
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(
      <ReportsHeader
        cursor={{ granularity: 'custom', start: '2026-04-01', end: '2027-03-31' }}
        onChange={() => {}}
      />
    );
  });
  const icon = tree.root.find(
    (n) => n.props.accessibilityLabel === 'Export reports' && typeof n.props.onPress === 'function'
  );
  act(() => icon.props.onPress());
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/export',
    params: { from: '2026-04-01', to: '2027-03-31' },
  });
  act(() => tree.unmount());
});
