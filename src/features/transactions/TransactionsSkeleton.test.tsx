/**
 * The loading placeholder is drawn from the same parts as the page it stands in for, so the page fills in when the
 * data lands instead of reflowing: the figure, the week, the filter row, then days with their entries.
 */
import { StyleSheet } from 'react-native';
import { create, act, ReactTestRenderer, type ReactTestInstance } from 'react-test-renderer';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => true }));

import { CAPSULE } from '@/components/Capsule';
import { HEADER } from '@/components/headerMetrics';
import { ROW_GAP, ROW_ICON } from '@/components/rowMetrics';
import { theme } from '@/constants/theme';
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
  expect(flat(week).filter((s) => s.width === CAPSULE)).toHaveLength(7);
  act(() => week.unmount());
  const month = render('month');
  expect(flat(month).filter((s) => s.width === CAPSULE)).toHaveLength(0);
  expect(flat(month).some((s) => s.width === 112 && s.height === 14)).toBe(true);
  act(() => month.unmount());
});

const isLane = (n: ReactTestInstance) => typeof n.type === 'string' && n.props.style === timeline.lane;

it('has the filter row (the Filters disc and the pill of types) and two days, each with its entries on a white tile', () => {
  const tree = render();
  const styles = flat(tree);
  expect(styles.filter((s) => s.width === HEADER.disc && s.height === HEADER.disc)).toHaveLength(1);
  expect(
    styles.filter(
      (s) => s.flex === 1 && s.height === HEADER.disc && s.backgroundColor === theme.colors.surface
    )
  ).toHaveLength(1);
  // The days sit where the real ones do: in the same styles as theirs, under the filter row's gap.
  expect(
    tree.root.findAll(
      (n) => typeof n.type === 'string' && n.props.style === timeline.day && n.findAll(isLane).length === 1
    )
  ).toHaveLength(2);
  expect(styles.filter((s) => Object.keys(s).join() === 'height' && s.height === 4)).toHaveLength(1);
  // 3 + 2 entries, each with the real row's badge and least height.
  const row = StyleSheet.flatten(timeline.line)!;
  expect(styles.filter((s) => s.width === ROW_ICON && s.height === ROW_ICON)).toHaveLength(5);
  expect(styles.filter((s) => s.minHeight === row.minHeight && s.columnGap === ROW_GAP)).toHaveLength(5);
  expect(styles.filter((s) => s.minHeight === 32)).toHaveLength(2);
  // One tile a day; the figures stand on the page, as the real ones do. Nothing is edged or lifted.
  expect(
    styles.filter((s) => s.backgroundColor === theme.colors.surface && s.borderRadius === theme.radius.xl2)
  ).toHaveLength(2);
  expect(styles.some((s) => s.borderWidth != null || s.elevation != null)).toBe(false);
  act(() => tree.unmount());
});
