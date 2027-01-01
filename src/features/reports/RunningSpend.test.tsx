import { contrastRatio } from '@/lib/color';
import { PALETTES } from '@/theme/palette';
import { running, RunningSpend } from './RunningSpend';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { applyScheme, getScheme } from '@/theme/scheme';
import { PanResponder } from 'react-native';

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
it.each(['light', 'dark'] as const)('steps through the running balance in %s mode', (mode) => {
  const before = getScheme();
  const gestures = jest.spyOn(PanResponder, 'create');
  const onOpenDay = jest.fn();
  let tree!: ReactTestRenderer;
  try {
    applyScheme(mode);
    act(() => {
      tree = create(
        <>
          <RunningSpend
            onOpenDay={onOpenDay}
            series={{ current, previous: [] }}
            range={range}
            prior={range}
            today="2024-02-03"
          />
        </>
      );
    });
    const chart = () => tree.root.findByProps({ accessibilityLabel: 'Running spending total' });
    expect(chart().props.accessibilityValue.now).toBe(2);
    act(() => chart().props.onAccessibilityAction({ nativeEvent: { actionName: 'decrement' } }));
    expect(chart().props.accessibilityValue.now).toBe(1);
    // Said as a date, not as "2024-02-02".
    const day = new Date(2024, 1, 2).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
    act(() => tree.root.findByProps({ accessibilityLabel: `Open entries for ${day}` }).props.onPress());
    expect(onOpenDay).toHaveBeenCalledWith('2024-02-02');
    const gesture = gestures.mock.calls[0][0];
    const event = { nativeEvent: { locationX: 6 } } as import('react-native').GestureResponderEvent;
    const drag = (dx: number, dy: number) => ({ dx, dy }) as import('react-native').PanResponderGestureState;
    expect(gesture.onMoveShouldSetPanResponderCapture?.(event, drag(4, 30))).toBe(false);
    expect(gesture.onMoveShouldSetPanResponderCapture?.(event, drag(30, 4))).toBe(true);
    act(() => {
      gesture.onPanResponderMove?.(event, drag(-44, 0));
    });
    expect(chart().props.accessibilityValue.now).toBe(0);
    const surface = chart().findAll((n) => typeof n.props?.onPress === 'function')[0];
    act(() => surface.props.onPress({ nativeEvent: { locationX: 294 } }));
    expect(chart().props.accessibilityValue.now).toBe(2);
  } finally {
    act(() => tree?.unmount());
    gestures.mockRestore();
    applyScheme(before);
  }
});

it('does not link future dates or multi-day buckets to one day', () => {
  const open = jest.fn();
  let tree!: ReactTestRenderer;
  const renderRange = (end: string, today: string) => (
    <RunningSpend
      range={{ ...range, end }}
      prior={range}
      today={today}
      series={{ current, previous: null }}
      onOpenDay={open}
    />
  );
  const links = () => tree.root.findAll((n) => n.props.accessibilityLabel?.startsWith?.('Open entries for '));
  act(() => {
    tree = create(renderRange(range.end, '2024-02-01'));
  });
  try {
    expect(links()).toHaveLength(0);
    act(() => tree.update(renderRange('2024-12-31', '2024-12-31')));
    expect(links()).toHaveLength(0);
    act(() => tree.update(renderRange(range.end, range.end)));
    expect(links().length).toBeGreaterThan(0);
  } finally {
    act(() => tree.unmount());
  }
});

it.each(['light', 'dark'] as const)('keeps chart labels and selected days legible in %s mode', (mode) => {
  const c = PALETTES[mode];
  for (const [ink, fill] of [
    [c.link, c.home.selected],
    [c.textSecondary, c.surface],
    [c.onCoral, c.coral],
    [c.onInk, c.ink],
  ]) {
    expect(contrastRatio(ink, fill)).toBeGreaterThanOrEqual(4.5);
  }
});

it('draws the chart at its measured width, so its end dot stays round', () => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <RunningSpend series={{ current, previous: null }} range={range} prior={range} today="2024-02-03" />
    );
  });
  try {
    const chart = () => tree.root.findByProps({ accessibilityLabel: 'Running spending total' });
    act(() => chart().props.onLayout({ nativeEvent: { layout: { width: 345, height: 114 } } }));
    expect(tree.root.findAll((n) => n.props.viewBox === '0 0 345 114').length).toBeGreaterThan(0);
    expect(tree.root.findAll((n) => n.props.r === 6 && n.props.cx === 337).length).toBeGreaterThan(0);
    const surface = chart().findAll((n) => typeof n.props?.onPress === 'function')[0];
    act(() => surface.props.onPress({ nativeEvent: { locationX: 172 } }));
    expect(chart().props.accessibilityValue.now).toBe(1);
  } finally {
    act(() => tree.unmount());
  }
});
