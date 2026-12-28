/**
 * The loading placeholder is drawn from the same parts as the page it stands in for, so the page fills in when the
 * data lands instead of reflowing: the figure, the week, the filter row, then days with their entries.
 */
import { StyleSheet } from 'react-native';
import { create, act, ReactTestRenderer } from 'react-test-renderer';
import { theme } from '@/constants/theme';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));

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

it('reserves the seven date cells on first opening and a single picker in month view', () => {
  const week = render();
  expect(flat(week).filter((s) => s.width === 24 && s.height === 24 && s.borderRadius === 12)).toHaveLength(
    7
  );
  act(() => week.unmount());
  const month = render('month');
  expect(flat(month).filter((s) => s.width === 24 && s.height === 24)).toHaveLength(0);
  expect(flat(month).some((s) => s.width === 112 && s.height === 14)).toBe(true);
  act(() => month.unmount());
});

it('has the filter row (the Filters button and four choices) and two days as Home’s card, each with its entries', () => {
  const tree = render();
  const styles = flat(tree);
  // The Filters circle, 50 dp like the real one, and the four type choices.
  const round = styles.filter((s) => s.height === 40 && typeof s.width === 'number' && s.borderRadius === 20);
  expect(round).toHaveLength(4);
  expect(styles.filter((s) => s.width === 50 && s.height === 50 && s.borderRadius === 25)).toHaveLength(1);
  // The days sit where the real ones do: the same style as theirs, under the filter row's gap.
  const day = StyleSheet.flatten(timeline.day)!;
  expect(
    styles.filter((s) => Object.keys(s).join() === 'marginTop' && s.marginTop === day.marginTop)
  ).toHaveLength(2);
  expect(styles.filter((s) => Object.keys(s).join() === 'height' && s.height === 4)).toHaveLength(1);
  // No marker rail beside a day: the card (Home's, 12 dp inset) holds its heading and rows.
  expect(
    styles.filter((s) => s.width === 32 && s.alignItems === 'center' && s.height === undefined)
  ).toHaveLength(5);
  expect(
    styles.filter(
      (s) =>
        s.marginHorizontal === 16 &&
        s.borderWidth === StyleSheet.hairlineWidth &&
        s.borderRadius === theme.radius.xl &&
        s.paddingTop !== 8 &&
        // The Spent card above the days has the same corners.
        s.paddingHorizontal === undefined
    )
  ).toHaveLength(2);
  expect(styles.filter((s) => s.minHeight === 28)).toHaveLength(2);
  // 3 + 2 entries, each with a 40 dp category disc like Home's.
  expect(styles.filter((s) => s.width === 32 && s.height === 32 && s.borderRadius === 16)).toHaveLength(5);
  act(() => tree.unmount());
});
