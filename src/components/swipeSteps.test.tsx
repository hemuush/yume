/** A sideways drag on the date pickers steps them, through the same gesture as Activity's day. */
import { create, act, ReactTestRenderer } from 'react-test-renderer';
import { PanResponder, Text } from 'react-native';

jest.mock('@expo/vector-icons/Feather', () => () => null);
jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/lib/haptics', () => ({ haptics: { tap: jest.fn() } }));
jest.mock('@/theme/AccentContext', () => ({
  useAccent: () => ({ dot: '#F0876A', accent: '#8FCBFF', secondary: '#8FE8C8' }),
}));
jest.mock('@/components/ModalSheet', () => ({
  ModalSheet: ({ visible, children }: { visible: boolean; children: React.ReactNode }) =>
    visible ? children : null,
}));

import { CalendarSheet } from './CalendarSheet';
import { SwipeView } from './SwipeView';
import { RangeSheet } from '@/features/reports/RangeSheet';

const create_ = jest.spyOn(PanResponder, 'create');
const drag = (dx: number) => {
  const config = create_.mock.calls.at(-1)![0];
  act(() => {
    config.onPanResponderGrant!({} as never, {} as never);
    config.onPanResponderRelease!({} as never, { dx, dy: 0, vx: 0 } as never);
  });
};
beforeEach(() => create_.mockClear());
const shows = (r: ReactTestRenderer, title: string) =>
  r.root.findAllByType(Text).some((t) => t.props.children === title);

it('turns the calendar a month at a time, and stops at the last allowed one', () => {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(
      <CalendarSheet visible value="2026-10-08" maxDate="2026-10-31" onClose={jest.fn()} onPick={jest.fn()} />
    );
  });
  drag(120);
  expect(shows(r, 'September 2026')).toBe(true);
  drag(-120);
  drag(-120);
  expect(shows(r, 'October 2026')).toBe(true);
  act(() => r.unmount());
});

it('turns the custom range a month at a time, and not past this month', () => {
  jest.useFakeTimers({ now: new Date(2026, 9, 8, 12) });
  let r!: ReactTestRenderer;
  act(() => {
    r = create(
      <RangeSheet
        visible
        initial={{ start: '2026-10-01', end: '2026-10-08' }}
        onClose={jest.fn()}
        onApply={jest.fn()}
      />
    );
  });
  drag(-120);
  expect(shows(r, 'October 2026')).toBe(true);
  drag(120);
  expect(shows(r, 'September 2026')).toBe(true);
  act(() => r.unmount());
  jest.useRealTimers();
});

it('leaves the drag alone where there is nothing to step to', () => {
  let r!: ReactTestRenderer;
  const view = (off: boolean) => (
    <SwipeView testID="v" off={off} onStep={jest.fn()} canStepForward>
      <Text>row</Text>
    </SwipeView>
  );
  act(() => {
    r = create(view(true));
  });
  const handlers = () => r.root.findAll((n) => typeof n.props.onResponderRelease === 'function');
  expect(handlers()).toHaveLength(0);
  act(() => r.update(view(false)));
  expect(handlers().length).toBeGreaterThan(0);
  act(() => r.unmount());
});
