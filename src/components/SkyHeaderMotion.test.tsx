import { View } from 'react-native';
import { act, create, ReactTestRenderer } from 'react-test-renderer';

const mockReaction: { prepare?: () => number; react?: (now: number, prev: number | null) => void } = {};
const mockScroll = jest.fn();
let mockHandlers: Record<string, (event: unknown) => void>;
let mockReduce = false;
jest.mock('react-native-reanimated', () => ({
  ...require('@/test-support/reanimatedMock').createReanimatedMock(),
  useAnimatedReaction: (prepare: () => number, react: (now: number, prev: number | null) => void) => {
    mockReaction.prepare = prepare;
    mockReaction.react = react;
  },
  useAnimatedScrollHandler: (handlers: typeof mockHandlers) => {
    mockHandlers = handlers;
    return handlers;
  },
  scrollTo: (...args: unknown[]) => mockScroll(...args),
}));
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => mockReduce }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock('./SkyBackdrop', () => ({ SkyBackdrop: () => null }));

import { HeaderSummary, SkyHeader } from './SkyHeader';
import { useCollapsingHeader } from '@/hooks/useCollapsingHeader';
import { renderHook } from '@/test-support/renderHook';

it('starts each screen with its own last measured header height', () => {
  const activity = renderHook(() => useCollapsingHeader('test-activity'));
  act(() => activity.result.current.collapse.onMeasure(168, 110));
  activity.unmount();

  const profile = renderHook(() => useCollapsingHeader('test-profile'));
  expect(profile.result.current.headerHeight).toBe(58);
  act(() => profile.result.current.collapse.onMeasure(90, 32));
  profile.unmount();

  const returned = renderHook(() => useCollapsingHeader('test-activity'));
  expect(returned.result.current.headerHeight).toBe(168);
  expect(returned.result.current.collapsedHeight).toBe(58);
  returned.unmount();
});

it('eases a single-row summary over a row even when only 2 dp of padding collapse', () => {
  const scrollY = { value: 0 };
  const distance = { value: 2 };
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <SkyHeader
        title="Loans"
        summary={<View />}
        collapse={{ scrollY, distance, onMeasure: jest.fn() } as never}
      />
    );
  });
  for (const [offset, progress] of [
    [-5, 0],
    [2, 2 / 44],
    [22, 0.5],
    [44, 1],
    [100, 1],
    [0, 0],
  ]) {
    scrollY.value = offset;
    expect(mockReaction.prepare!()).toBeCloseTo(progress);
  }
  act(() => tree.unmount());
});

it('keeps invisible period controls out of touch/focus and avoids compact-chip flicker', () => {
  const scrollY = { value: 0 };
  const distance = { value: 100 };
  let root!: ReactTestRenderer;
  act(() => {
    root = create(
      <SkyHeader
        title="Activity"
        collapse={
          {
            scrollY,
            distance,
            onMeasure: jest.fn(),
          } as never
        }
        collapsedAccessory={<View testID="compact-period" />}
      >
        <View testID="expanded-period" />
      </SkyHeader>
    );
  });
  const state = (id: string) => root.root.findByProps({ testID: id }).parent!.props;
  let prev: number | null = null;
  const move = (y: number) => {
    scrollY.value = y;
    act(() => {
      const now = mockReaction.prepare!();
      mockReaction.react!(now, prev);
      prev = now;
    });
  };
  expect(state('compact-period').pointerEvents).toBe('none');
  move(51);
  expect(state('compact-period').pointerEvents).toBe('none');
  expect(state('expanded-period').pointerEvents).toBe('none');
  move(91);
  expect(state('compact-period').pointerEvents).toBe('auto');
  move(89);
  expect(state('compact-period').pointerEvents).toBe('auto');
  move(74);
  expect(state('compact-period').pointerEvents).toBe('none');
  move(0);
  expect(state('expanded-period').pointerEvents).toBe('auto');
  act(() => root.unmount());
});

it.each([false, true])(
  'preserves the native scroll offset without a release snap (reduced motion: %s)',
  (reduce) => {
    mockReduce = reduce;
    mockScroll.mockClear();
    let header!: ReturnType<typeof useCollapsingHeader>;
    function Harness() {
      header = useCollapsingHeader('test-scroll');
      header.collapse.distance.value = 100;
      return null;
    }
    let root!: ReactTestRenderer;
    act(() => {
      root = create(<Harness />);
    });
    try {
      act(() => mockHandlers.onScroll({ contentOffset: { y: 70 } }));
      expect(header.collapse.scrollY.value).toBe(70);
      act(() => mockHandlers.onScroll({ contentOffset: { y: 30 } }));
      expect(header.collapse.scrollY.value).toBe(30);
      // Where the list stops is re-read (a throttled last event can miss it), but nothing scrolls or snaps.
      act(() => mockHandlers.onMomentumEnd({ contentOffset: { y: 0 } }));
      expect(header.collapse.scrollY.value).toBe(0);
      expect(mockScroll).not.toHaveBeenCalled();
    } finally {
      act(() => root.unmount());
      mockReduce = false;
    }
  }
);

it('keeps a larger title row visible after font scaling changes its measured height', () => {
  const onMeasure = jest.fn();
  let root!: ReactTestRenderer;
  act(() => {
    root = create(
      <SkyHeader
        title="Plan"
        collapse={{ scrollY: { value: 0 }, distance: { value: 0 }, onMeasure } as never}
      />
    );
  });
  const layouts = root.root.findAll(
    (node) => node.type === View && typeof node.props.onLayout === 'function'
  );
  const event = (height: number) => ({ nativeEvent: { layout: { height } } });
  act(() => layouts[0].props.onLayout(event(150)));
  expect(onMeasure).toHaveBeenLastCalledWith(150, 94);
  act(() => layouts[1].props.onLayout(event(64)));
  expect(onMeasure).toHaveBeenLastCalledWith(150, 74);
  onMeasure.mockClear();
  act(() => layouts[1].props.onLayout(event(0)));
  act(() => layouts[0].props.onLayout(event(0)));
  act(() => layouts[0].props.onLayout(event(150)));
  expect(onMeasure).not.toHaveBeenCalled();
  act(() => root.unmount());
});

it('never squeezes the title for the summary beside it, so a title is not cut by a figure that is still hidden', () => {
  const { StyleSheet } = require('react-native');
  let root!: ReactTestRenderer;
  act(() => {
    root = create(
      <SkyHeader
        title="Savings goals"
        collapse={{ scrollY: { value: 0 }, distance: { value: 100 }, onMeasure: jest.fn() } as never}
        summary={<View testID="summary" />}
      />
    );
  });
  const title = root.root.findAll(
    (n) => n.props.accessibilityRole === 'header' && n.props.children === 'Savings goals'
  )[0];
  const summary = root.root.findByProps({ testID: 'summary' }).parent!;
  const style = (node: { props: { style?: unknown } }) => StyleSheet.flatten(node.props.style);
  // Even a hair less than the text needs puts an ellipsis in it. Only the summary gives way.
  expect(style(title).flexShrink).toBe(0);
  expect(style(title).maxWidth).toBe('100%');
  expect(style(summary).flexShrink).toBeGreaterThan(0);
  expect(style(summary).minWidth).toBe(0);
  act(() => root.unmount());
});

it.each([false, true])(
  'keeps the main title pinned and respects reduced motion when returning to the top (%s)',
  (reduce) => {
    mockReduce = reduce;
    const scroll = jest.fn();
    let tree!: ReactTestRenderer;
    try {
      act(() => {
        tree = create(<SkyHeader title="Activity" mainTab onTabTitlePress={scroll} />);
      });
      const target = tree.root.findAll(
        (n) => n.props.accessibilityLabel === 'Activity, scroll to top' && n.props.onPress
      )[0];
      act(() => target.props.onPress());
      expect(scroll).toHaveBeenCalledWith(!reduce);
    } finally {
      mockReduce = false;
      act(() => tree.unmount());
    }
  }
);

it('keeps the collapsed summary on one line at large text, so it cannot stretch the open header while unseen', () => {
  const { Dimensions, Text } = require('react-native');
  // The app's Text drops a one-line limit above this size; the test window's text is that large.
  expect(Dimensions.get('window').fontScale).toBeGreaterThan(1.3);
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<HeaderSummary figure="₹23,249" rest="due in 14 days" dot="#8FCBFF" />);
  });
  expect(tree.root.findAllByType(Text)[0].props.numberOfLines).toBe(1);
  act(() => tree.unmount());
});
