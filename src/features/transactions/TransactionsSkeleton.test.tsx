/**
 * The loading placeholder is drawn from the same parts as the page it stands in for, so the page fills in when the
 * data lands instead of reflowing: the figure, the week, the filter row, then days with their entries.
 */
import { StyleSheet } from 'react-native';
import { create, act, ReactTestRenderer } from 'react-test-renderer';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => true }));

import { TransactionsSkeleton } from './TransactionsSkeleton';
import { styles as timeline } from './TimelineDay.styles';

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

it('reserves the seven day columns on first opening and a single picker in month view', () => {
  const week = render();
  expect(flat(week).filter((s) => s.width === 3)).toHaveLength(7);
  act(() => week.unmount());
  const month = render('month');
  expect(flat(month).filter((s) => s.width === 3)).toHaveLength(0);
  expect(flat(month).some((s) => s.width === 112 && s.height === 14)).toBe(true);
  act(() => month.unmount());
});

it('has the filter row (the Filters button and four choices) and two days, each with its entries, on the bare page', () => {
  const tree = render();
  const styles = flat(tree);
  // The four type choices as words, and the Filters icon in its 44 dp button.
  expect(styles.filter((s) => s.height === 12 && typeof s.width === 'number')).toHaveLength(4);
  expect(styles.filter((s) => s.width === 44 && s.height === 44)).toHaveLength(1);
  // The days sit where the real ones do: the same style as theirs, under the filter row's gap.
  const day = StyleSheet.flatten(timeline.day)!;
  expect(
    styles.filter((s) => Object.keys(s).join() === 'marginTop' && s.marginTop === day.marginTop)
  ).toHaveLength(2);
  expect(styles.filter((s) => Object.keys(s).join() === 'height' && s.height === 4)).toHaveLength(1);
  // 3 + 2 entries, each with the real row's icon slot and least height.
  expect(styles.filter((s) => s.width === 20 && s.height === 20 && s.borderRadius === 10)).toHaveLength(5);
  expect(styles.filter((s) => s.minHeight === 48 && s.columnGap === 16)).toHaveLength(5);
  expect(styles.filter((s) => s.minHeight === 32)).toHaveLength(2);
  // No card anywhere: nothing is edged or lifted.
  expect(styles.some((s) => s.borderWidth != null || s.elevation != null)).toBe(false);
  act(() => tree.unmount());
});
