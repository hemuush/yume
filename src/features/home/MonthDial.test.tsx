/** The month ring: today's dot, the bill dots and the day numbers around it. */
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { Circle, Text as SvgText } from 'react-native-svg';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());

import { theme } from '@/constants/theme';
import { homeInk } from '@/theme/ink';
import { MonthDial } from './MonthDial';

function render(over: Partial<React.ComponentProps<typeof MonthDial>> = {}) {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <MonthDial
        daily={[]}
        today="2026-12-26"
        currentMonth
        progressLabel="Day 26 of 31"
        balance={<></>}
        {...over}
      />
    );
  });
  return tree;
}
const numbers = (t: ReactTestRenderer) => t.root.findAllByType(SvgText).map((n) => n.props.children);
const dots = (t: ReactTestRenderer, fill: string) =>
  t.root.findAllByType(Circle).filter((n) => n.props.fill === fill);

it('names the 1st, 8th, 16th and 24th, except the one that is today', () => {
  expect(numbers(render())).toEqual([1, 8, 16, 24]);
  expect(numbers(render({ today: '2026-12-08' }))).toEqual([1, 16, 24]);
});

it('drops the numbers where the ring is too small to read them', () => {
  expect(numbers(render({ balance: undefined }))).toEqual([]);
});

it('marks today with one dot outside the ring, and a past month with none', () => {
  expect(dots(render(), homeInk.today)).toHaveLength(1);
  expect(dots(render({ currentMonth: false, today: '2026-11-30' }), homeInk.today)).toHaveLength(0);
});

it('keeps a bill due today apart from today’s own dot', () => {
  const tree = render({ billDays: [26, 28] });
  const [today] = dots(tree, homeInk.today);
  const bills = dots(tree, theme.colors.dueInk);
  expect(bills).toHaveLength(2);
  for (const bill of bills) {
    const apart = Math.hypot(bill.props.cx - today.props.cx, bill.props.cy - today.props.cy);
    expect(apart).toBeGreaterThan(bill.props.r + today.props.r);
  }
});
