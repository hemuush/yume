import { running, RunningSpend } from './RunningSpend';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { applyScheme, getScheme } from '@/theme/scheme';
import { ShareRing } from './ShareRing';
import { PanResponder } from 'react-native';
import type { CategoryBreakdownItem } from '@/db/reports';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
const range = { start: '2024-02-01', end: '2024-02-29' };
const current = [
  { date: '2024-02-03', totalMinor: -2000 },
  { date: '2024-02-01', totalMinor: 10000 },
];
it('carries a balance over quiet days and deducts later refunds', () => {
  expect(running(current, range, '2024-02-04').map((r) => r.total)).toEqual([10000, 10000, 8000, 8000]);
  expect(running(current, range, range.end)).toHaveLength(29);
  expect(running(current, { start: range.start, end: range.start }, range.end)[0].total).toBe(10000);
});
it('keeps the exact end of a partial year and does not discard a refund credit', () => {
  const points = [
    { date: '2024-01-01', totalMinor: -70 },
    { date: '2024-02-29', totalMinor: 100 },
  ];
  const rows = running(points, { start: '2024-01-01', end: '2024-12-31' }, '2024-03-02');
  expect(rows.at(-1)).toMatchObject({ total: 30, date: '2024-03-02' });
  expect(rows.length).toBeLessThanOrEqual(120);
});
it.each(['light', 'dark'] as const)(
  'steps through the running balance and selects a donut segment in %s mode',
  (mode) => {
    const before = getScheme();
    const gestures = jest.spyOn(PanResponder, 'create');
    const onSelect = jest.fn();
    const rows = ['a', 'b'].map((categoryId, i) => ({
      categoryId,
      name: categoryId,
      color: '#245797',
      totalMinor: i ? 6000 : 2000,
      count: 1,
    })) as CategoryBreakdownItem[];
    let tree!: ReactTestRenderer;
    try {
      applyScheme(mode);
      act(() => {
        tree = create(
          <>
            <RunningSpend series={{ current, previous: [] }} range={range} prior={range} today="2024-02-03" />
            <ShareRing diameter={104} rows={rows} onSelect={onSelect} />
          </>
        );
      });
      const chart = () => tree.root.findByProps({ accessibilityLabel: 'Running spending total' });
      expect(chart().props.accessibilityValue.now).toBe(2);
      act(() => chart().props.onAccessibilityAction({ nativeEvent: { actionName: 'decrement' } }));
      expect(chart().props.accessibilityValue.now).toBe(1);
      const gesture = gestures.mock.calls[0][0];
      const event = { nativeEvent: { locationX: 6 } } as import('react-native').GestureResponderEvent;
      const drag = (dx: number, dy: number) =>
        ({ dx, dy }) as import('react-native').PanResponderGestureState;
      expect(gesture.onMoveShouldSetPanResponderCapture?.(event, drag(4, 30))).toBe(false);
      expect(gesture.onMoveShouldSetPanResponderCapture?.(event, drag(30, 4))).toBe(true);
      act(() => {
        gesture.onPanResponderMove?.(event, drag(-44, 0));
      });
      expect(chart().props.accessibilityValue.now).toBe(0);
      const surface = chart().findAll((n) => typeof n.props?.onPress === 'function')[0];
      act(() => surface.props.onPress({ nativeEvent: { locationX: 294 } }));
      expect(chart().props.accessibilityValue.now).toBe(2);
      const ring = tree.root
        .findByType(ShareRing)
        .findAll((node) => typeof node.props.onPress === 'function')[0];
      ring.props.onPress({ nativeEvent: { locationX: 10, locationY: 52 } });
      expect(onSelect).toHaveBeenCalledWith(rows[1]);
      ring.props.onPress({ nativeEvent: { locationX: 83, locationY: 21 } });
      expect(onSelect).toHaveBeenLastCalledWith(rows[0]);
      ring.props.onPress({ nativeEvent: { locationX: 0, locationY: 0 } });
      expect(onSelect).toHaveBeenCalledTimes(2);
    } finally {
      act(() => tree?.unmount());
      gestures.mockRestore();
      applyScheme(before);
    }
  }
);
