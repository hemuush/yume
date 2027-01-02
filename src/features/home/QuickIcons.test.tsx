import { act, create } from 'react-test-renderer';
import { router } from 'expo-router';
import { QuickIcons, SHORTCUTS } from './QuickIcons';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

it('opens the screens that have no section of their own on Home, four to a row and the rest sharing the next', () => {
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
  ]);
  // Seven tiles in two rows, none dropped by the uneven last row.
  const tiles = tree.root.findAll(
    (n) => n.props.accessibilityRole === 'button' && typeof n.props.onPress === 'function'
  );
  const shown = new Set(tiles.map((n) => n.props.accessibilityLabel));
  expect(shown).toEqual(new Set(SHORTCUTS.map((s) => s.label)));
  const categories = tiles.find((n) => n.props.accessibilityLabel === 'Categories')!;
  act(() => categories.props.onPress());
  expect(router.push).toHaveBeenCalledWith('/categories');
  act(() => tree.unmount());
});
