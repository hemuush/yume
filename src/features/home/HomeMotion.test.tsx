import { Animated, Text } from 'react-native';

import { act, create, ReactTestRenderer } from 'react-test-renderer';

let mockReduce = false;
const mockCompletions: { target: number; finish: (finished: boolean) => void }[] = [];
const mockTargets: number[] = [];
jest.mock('react-native-reanimated', () => ({
  ...require('@/test-support/reanimatedMock').createReanimatedMock(),
  withTiming: (target: number, _config: unknown, finish?: (finished: boolean) => void) => {
    mockTargets.push(target);
    if (finish) mockCompletions.push({ target, finish });
    return target;
  },
}));
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => mockReduce }));
jest.mock('@expo/vector-icons/Feather', () => () => null);
jest.mock('@expo/vector-icons/MaterialCommunityIcons', () => () => null);
jest.mock('@/lib/haptics', () => ({ haptics: { tap: jest.fn() } }));
jest.mock('@/theme/AccentContext', () => ({
  useAccent: () => ({ accent: '#8FCBFF', secondary: '#8FE8C8' }),
}));
jest.mock('@/theme/PrivacyContext', () => ({ usePrivacy: () => ({ hideAmounts: false }) }));
jest.mock('./HeroActions', () => ({ HeroActions: () => null }));

import { CountUpAmount } from '@/components/CountUpAmount';
import { ThisMonthHero } from './ThisMonthHero';
import { usePressScale } from '@/hooks/usePressScale';
import { MonthLine } from './MonthLine';
import { buildMonthCurve } from './monthCurve';

const text = (r: ReactTestRenderer) =>
  r.root
    .findAllByType(Text)
    .map((n) =>
      [n.props.children]
        .flat(Infinity)
        .filter((c) => typeof c === 'string' || typeof c === 'number')
        .join('')
    )
    .join(' ');
let roots: ReactTestRenderer[] = [];
function render(node: React.ReactElement) {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(node);
  });
  roots.push(r);
  return r;
}
beforeEach(() => {
  mockReduce = false;
  mockCompletions.length = 0;
  mockTargets.length = 0;
});
afterEach(() => {
  act(() => roots.forEach((r) => r.unmount()));
  roots = [];
  jest.restoreAllMocks();
});

it('shows settled money immediately when opening a screen by default', () => {
  const timing = jest.spyOn(Animated, 'timing');
  const r = render(<CountUpAmount minor={12345600} />);
  expect(text(r)).toContain('₹1,23,456');
  expect(timing).not.toHaveBeenCalled();
});

it('changes a figure at once instead of rolling it, with no animation or listener', () => {
  const timing = jest.spyOn(Animated, 'timing');
  const r = render(<CountUpAmount minor={100000} />);
  expect(text(r)).toContain('₹1,000');
  act(() => {
    r.update(<CountUpAmount minor={300000} />);
  });
  expect(text(r)).toContain('₹3,000');
  mockReduce = true;
  act(() => {
    r.update(<CountUpAmount minor={500000} />);
  });
  expect(text(r)).toContain('₹5,000');
  expect(timing).not.toHaveBeenCalled();
});

it('keeps the month label, figures and current-month chips together through interrupted transitions', () => {
  const displayed = jest.fn();
  const hero = (key: string, income: number) => (
    <ThisMonthHero
      periodKey={key}
      direction={-1}
      incomeMinor={income}
      spentMinor={0}
      savingsMinor={0}
      surplusMinor={income}
      canStepForward
      onStep={jest.fn()}
      onPeriodDisplayed={displayed}
      today={key === 'month:0' ? { spentMinor: 13200, goalMinor: 50000 } : null}
      spendingTrend={
        key === 'month:0' ? { daily: [{ date: '2026-10-10', totalMinor: 13200 }], today: '2026-10-10' } : null
      }
    />
  );
  const r = render(hero('month:0', 100000));
  act(() =>
    r.root.find((n) => n.props.accessibilityHint === 'How it adds up' && n.props.onPress).props.onPress()
  );
  act(() => r.update(hero('month:-1', 200000)));
  const stale = mockCompletions.at(-1)!;
  expect(r.root.findAllByType(CountUpAmount)[0].props.minor).toBe(100000);
  expect(text(r)).toContain('₹368 left');
  act(() => r.update(hero('month:-2', 300000)));
  const latest = mockCompletions.at(-1)!;
  act(() => stale.finish(true));
  expect(r.root.findAllByType(CountUpAmount)[0].props.minor).toBe(100000);
  act(() => latest.finish(true));
  expect(r.root.findAllByType(CountUpAmount)[0].props.minor).toBe(300000);
  expect(text(r)).not.toContain('₹368 left');
  expect(displayed.mock.calls.map(([key]) => key)).toEqual(['month:0', 'month:-2']);
  act(() => r.unmount());
  roots = roots.filter((root) => root !== r);
  act(() => latest.finish(true));
  expect(displayed).toHaveBeenCalledTimes(2);
});

it('cancels press feedback on reduced-motion changes and unmount', () => {
  let feedback!: ReturnType<typeof usePressScale>;
  function Button() {
    feedback = usePressScale(0.92);
    return <Text>Button</Text>;
  }
  const anim = { start: jest.fn(), stop: jest.fn(), reset: jest.fn() };
  const timing = jest.spyOn(Animated, 'timing').mockReturnValue(anim);
  const r = render(<Button />);
  const scale = feedback.animatedStyle.transform[0].scale;
  const stop = jest.spyOn(scale, 'stopAnimation');
  act(() => {
    feedback.onPressIn();
    feedback.onPressOut();
  });
  expect(stop).toHaveBeenCalledTimes(2);
  // Shrinks to 95%, then eases straight back to full size.
  expect(timing).toHaveBeenCalledWith(
    scale,
    expect.objectContaining({ toValue: 0.95, duration: 90, useNativeDriver: true })
  );
  expect(timing).toHaveBeenLastCalledWith(
    scale,
    expect.objectContaining({ toValue: 1, duration: 120, useNativeDriver: true })
  );
  mockReduce = true;
  act(() => r.update(<Button />));
  timing.mockClear();
  act(() => {
    feedback.onPressIn();
    feedback.onPressOut();
  });
  expect(timing).not.toHaveBeenCalled();
  stop.mockClear();
  act(() => r.unmount());
  roots = roots.filter((root) => root !== r);
  expect(stop).toHaveBeenCalled();
});

it('shows the day under the finger on the month line, and lets go of it when the finger lifts', () => {
  mockReduce = true;
  const curve = buildMonthCurve(
    [
      { date: '2026-10-01', totalMinor: 100000 },
      { date: '2026-10-05', totalMinor: 2650000 },
    ],
    '2026-10-01',
    '2026-10-31',
    '2026-10-10'
  );
  const r = render(<MonthLine curve={curve} spendableMinor={5000000} forecast={null} />);
  const outer = r.root.find((n) => n.props.accessibilityRole === 'image');
  expect(outer.props.accessibilityLabel).toContain('₹27,500 spent by 10 Oct');
  act(() => outer.props.onLayout({ nativeEvent: { layout: { width: 312, height: 140 } } }));
  const chart = r.root.find((n) => n.props.testID === 'month-line');
  // 312 wide with 6 of padding each side: the 5th of 31 days sits at 6 + 4/30 × 300 = 46.
  act(() => chart.props.onResponderGrant({ nativeEvent: { locationX: 46 } }));
  expect(text(r)).toContain('₹26,500 that day');
  expect(text(r)).toContain('₹27,500 so far');
  // Past today the finger stays on today.
  act(() => chart.props.onResponderMove({ nativeEvent: { locationX: 300 } }));
  expect(text(r)).toContain('₹0 that day');
  act(() => chart.props.onResponderRelease());
  expect(text(r)).not.toContain('so far');
});
