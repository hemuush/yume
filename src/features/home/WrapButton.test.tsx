/**
 * Home's Wrap button: nothing when no Wrap is ready, one tap plays the ready one, a pastel ring until
 * watched, and when both are ready a 2 asking which to play. All figures are made up.
 */
import { View, Text } from 'react-native';
import { create, act, ReactTestRenderer } from 'react-test-renderer';

jest.mock('@/lib/haptics', () => ({ haptics: { tap: jest.fn() } }));
jest.mock('@/theme/AccentContext', () => ({
  useAccent: () => ({ accent: '#8CCED6', secondary: '#8FE8C8' }),
}));
jest.mock('expo-linear-gradient', () => ({
  LinearGradient: ({ children }: { children: React.ReactNode }) => {
    const { View: Ring } = require('react-native');
    return <Ring testID="fresh-ring">{children}</Ring>;
  },
}));
// Sheets render their contents in place while open.
jest.mock('@/components/ModalSheet', () => ({
  ModalSheet: ({ visible, children }: { visible: boolean; children: React.ReactNode }) =>
    visible ? children : null,
}));

import { WrapButton } from './WrapButton';
import type { ReadyWrap } from '@/features/wrap/wrapWindow';
import { wrapDateLabel } from '@/lib/wrapPeriods';

const month: ReadyWrap = {
  period: 'month',
  key: '2026-09',
  label: 'September',
  spentMinor: 3_842_000,
  seen: false,
};
const week: ReadyWrap = {
  period: 'week',
  key: '2026-09-27',
  label: '27 Sept – 3 Oct',
  spentMinor: 615_000,
  seen: false,
};
const weekDates = wrapDateLabel({ start: '2026-09-27', end: '2026-10-03' });

function render(wraps: ReadyWrap[], onPlay = jest.fn(), onBrowse?: () => void) {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<WrapButton wraps={wraps} onPlay={onPlay} onBrowse={onBrowse} />);
  });
  return tree;
}
const byLabel = (tree: ReactTestRenderer, label: string) =>
  tree.root.find((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function');
const texts = (tree: ReactTestRenderer) =>
  tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));
const hasFreshRing = (tree: ReactTestRenderer) =>
  tree.root.findAll((n) => n.type === View && n.props.testID === 'fresh-ring').length > 0;

describe('Wrap button', () => {
  it('is not there when no Wrap is ready', () => {
    expect(render([]).toJSON()).toBeNull();
  });

  it('plays the one ready Wrap in a tap', () => {
    const onPlay = jest.fn();
    const tree = render([week], onPlay);
    act(() => byLabel(tree, `Play weekly Wrap, ${weekDates}`).props.onPress());
    expect(onPlay).toHaveBeenCalledWith(week);
  });

  it('opens browsing when there is no recap announcement', () => {
    const onBrowse = jest.fn();
    const tree = render([], jest.fn(), onBrowse);
    act(() => byLabel(tree, 'Browse Wraps').props.onPress());
    expect(onBrowse).toHaveBeenCalledTimes(1);
  });

  it('keeps its pastel ring until the Wrap is watched', () => {
    expect(hasFreshRing(render([month]))).toBe(true);
    expect(hasFreshRing(render([{ ...month, seen: true }]))).toBe(false);
  });

  it('asks which to play when both are ready', () => {
    const onPlay = jest.fn();
    const tree = render([month, week], onPlay);
    expect(texts(tree)).toContain('2');
    act(() => byLabel(tree, 'Play a Wrap, 2 ready').props.onPress());
    expect(onPlay).not.toHaveBeenCalled();
    expect(texts(tree)).toEqual(
      expect.arrayContaining([
        wrapDateLabel({ start: '2026-09-01', end: '2026-09-30' }),
        weekDates,
        'Monthly recap',
        'Weekly recap',
      ])
    );
    act(() => byLabel(tree, `Play weekly Wrap, ${weekDates}, ₹6,150 spent`).props.onPress());
    expect(onPlay).toHaveBeenCalledWith(week);
  });
});
