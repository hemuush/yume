import { act, create } from 'react-test-renderer';
import { router } from 'expo-router';
import { QuickIcons, SHORTCUTS } from './QuickIcons';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

it('opens the screens that have no section of their own on Home, the family sheet among them', () => {
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(<QuickIcons />);
  });
  expect(SHORTCUTS.map((s) => s.label)).toEqual([
    'Budgets',
    'Reports',
    'Invest',
    'Loans',
    'Goals',
    'Friends',
    'Categories',
    'Family sheet',
  ]);
  const family = tree.root.find(
    (n) => n.props.accessibilityLabel === 'Family sheet' && typeof n.props.onPress === 'function'
  );
  act(() => family.props.onPress());
  expect(router.push).toHaveBeenCalledWith('/family-sheet');
  act(() => tree.unmount());
});
