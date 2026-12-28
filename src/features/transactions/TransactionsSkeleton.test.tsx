/**
 * The loading placeholder is drawn from the same parts as the page it stands in for, so the page fills in when the
 * data lands instead of reflowing: the Spent card, the filter row, then days with a heading above a card of entries.
 */
import { StyleSheet } from 'react-native';
import { create, act, ReactTestRenderer } from 'react-test-renderer';
import { theme } from '@/constants/theme';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));

import { TransactionsSkeleton } from './TransactionsSkeleton';

function render(scope: 'week' | 'month' = 'week') {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<TransactionsSkeleton scope={scope} />);
  });
  return tree;
}

beforeEach(() => {
  jest.spyOn(require('react-native'), 'useWindowDimensions').mockReturnValue({
    width: 390,
    height: 800,
    scale: 3,
    fontScale: 1,
  });
});

afterEach(() => jest.restoreAllMocks());

const flat = (tree: ReactTestRenderer) =>
  tree.root
    .findAll((n) => typeof n.type === 'string' && n.props.style)
    .map((n) => StyleSheet.flatten(n.props.style) ?? {});

it('reserves the seven date cells on first opening and a single picker in month view', () => {
  const week = render();
  expect(flat(week).filter((s) => s.width === 20 && s.height === 16)).toHaveLength(7);
  act(() => week.unmount());
  const month = render('month');
  expect(flat(month).filter((s) => s.width === 20 && s.height === 16)).toHaveLength(0);
  expect(flat(month).some((s) => s.width === 112 && s.height === 14)).toBe(true);
  act(() => month.unmount());
});

it('has the filter row (four type tabs and Filters) and two days straight on the page, each with its entries', () => {
  const tree = render();
  const styles = flat(tree);
  // Four tab words, then the Filters icon.
  expect(styles.filter((s) => s.height === 12 && [18, 40, 48, 60].includes(s.width as number))).toHaveLength(
    4
  );
  expect(styles.filter((s) => s.width === 20 && s.height === 20)).toHaveLength(1);
  // No card around the top or a day.
  expect(styles.filter((s) => s.borderRadius === theme.radius.xl)).toHaveLength(0);
  expect(
    styles.filter((s) => s.width === 36 && s.alignItems === 'center' && s.height === undefined)
  ).toHaveLength(5);
  expect(styles.filter((s) => s.minHeight === 34)).toHaveLength(2);
  // 3 + 2 entries, each with its category disc.
  expect(styles.filter((s) => s.width === 36 && s.height === 36 && s.borderRadius === 18)).toHaveLength(5);
  act(() => tree.unmount());
});
