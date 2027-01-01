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

const create_ = jest.spyOn(PanResponder, 'create');
const drag = (dx: number) => {
  const config = create_.mock.calls[0][0];
  act(() => {
    config.onPanResponderGrant!({} as never, {} as never);
    config.onPanResponderRelease!({} as never, { dx, dy: 0, vx: 0 } as never);
  });
};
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
