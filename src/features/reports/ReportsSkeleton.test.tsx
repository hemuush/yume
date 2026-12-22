/** The loading placeholder is the Overview's tiles and list at the loaded page's width and top gap, not a guess. */
import { StyleSheet } from 'react-native';
import { create, act, ReactTestRenderer } from 'react-test-renderer';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));

import { ReportsSkeleton } from './ReportsSkeleton';
import { theme } from '@/constants/theme';

it('draws the four figure tiles then a category preview, as wide as the loaded cards and below the same gap', () => {
  const dimensions = jest
    .spyOn(require('react-native'), 'useWindowDimensions')
    .mockReturnValue({ width: 400, height: 800, fontScale: 1, scale: 1 });
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<ReportsSkeleton />);
  });
  const blocks = tree.root
    .findAll((n) => typeof n.type === 'string' && n.props.style)
    .map((n) => StyleSheet.flatten(n.props.style) ?? {})
    .filter((s) => typeof s.height === 'number' && s.height >= 100);
  const tiles = tree.root
    .findAll((n) => typeof n.type === 'string' && n.props.style)
    .map((n) => StyleSheet.flatten(n.props.style) ?? {})
    .filter((s) => s.height === 96);
  // Two tiles to a row, 8 dp apart.
  expect(tiles.map((t) => t.width)).toEqual([180, 180, 180, 180]);
  // 400 wide less a 16 dp gutter each side.
  expect(blocks.map((b) => [b.width, b.height])).toEqual([[368, 186]]);
  const wrap = tree.root.findByProps({ accessibilityLabel: 'Loading report' });
  expect(StyleSheet.flatten(wrap.props.style)).toMatchObject({
    paddingHorizontal: 16,
    paddingTop: Math.round(theme.layout.screenTopGap * 0.85 * 2) / 2,
  });
  act(() => tree.update(<ReportsSkeleton inline tab="trends" />));
  const inline = StyleSheet.flatten(
    tree.root.findByProps({ accessibilityLabel: 'Loading report' }).props.style
  );
  expect(inline.paddingHorizontal).toBeUndefined();
  expect(inline.paddingTop).toBeUndefined();
  act(() => tree.unmount());
  dimensions.mockRestore();
});
