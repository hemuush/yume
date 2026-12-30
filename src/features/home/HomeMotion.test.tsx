import { Animated, Text } from 'react-native';

import { act, create, ReactTestRenderer } from 'react-test-renderer';

let mockReduce = false;
const mockCompletions: { target: number; finish: (finished: boolean) => void }[] = [];
const mockTargets: number[] = [];
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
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
jest.mock('@/components/ActionSheet', () => ({ ActionSheet: () => null }));
jest.mock('./HeroActions', () => ({ HeroActions: () => null }));

import { CountUpAmount } from '@/components/CountUpAmount';
import { ThisMonthHero } from './ThisMonthHero';
import { usePressScale } from '@/hooks/usePressScale';
import { SuuRefreshBadge } from './SuuRefreshBadge';
import { SpendBars } from './SpendBars';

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

it('changes a figure at once instead of rolling it, fading only with motion allowed', () => {
  const timing = jest.spyOn(Animated, 'timing');
  const r = render(<CountUpAmount minor={100000} />);
  expect(text(r)).toContain('₹1,000');
  act(() => {
    r.update(<CountUpAmount minor={300000} />);
  });
  expect(text(r)).toContain('₹3,000');
  expect(timing).toHaveBeenCalledTimes(1);
  mockReduce = true;
  act(() => {
    r.update(<CountUpAmount minor={500000} />);
  });
  expect(text(r)).toContain('₹5,000');
  expect(timing).toHaveBeenCalledTimes(1);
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
      renderPeriod={(key) => <Text>{key}</Text>}
      onPeriodDisplayed={displayed}
      today={key === 'month:0' ? { spentMinor: 13200, goalMinor: 50000 } : null}
      spendingTrend={
        key === 'month:0'
          ? { daily: [{ date: '2026-10-10', totalMinor: 13200 }], today: '2026-10-10', mode: 'week' }
          : null
      }
    />
  );
  const r = render(hero('month:0', 100000));
  act(() =>
    r.root.find((n) => n.props.accessibilityHint === 'How it adds up' && n.props.onPress).props.onPress()
  );
  act(() => r.update(hero('month:-1', 200000)));
  const stale = mockCompletions.at(-1)!;
  expect(text(r)).toContain('month:0');
  expect(text(r)).toContain('₹368 left');
  act(() => r.update(hero('month:-2', 300000)));
  const latest = mockCompletions.at(-1)!;
  act(() => stale.finish(true));
  expect(text(r)).toContain('month:0');
  act(() => latest.finish(true));
  expect(text(r)).toContain('month:-2');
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
    expect.objectContaining({ toValue: 0.95, duration: 75, isInteraction: false, useNativeDriver: true })
  );
  expect(timing).toHaveBeenLastCalledWith(
    scale,
    expect.objectContaining({ toValue: 1, duration: 165, isInteraction: false, useNativeDriver: true })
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

it('labels days with full dates and takes its chart range from the parent period', () => {
  mockReduce = true;
  const daily = [{ date: '2026-10-10', totalMinor: 13200 }];
  const r = render(<SpendBars daily={daily} today="2026-10-10" />);
  expect(
    r.root.findAll(
      (n) =>
        typeof n.props.accessibilityLabel === 'string' &&
        /Saturday.*10.*October.*₹132/.test(n.props.accessibilityLabel)
    ).length
  ).toBeGreaterThan(0);
  expect(r.root.findAll((n) => n.props.accessibilityRole === 'tab')).toHaveLength(0);
  act(() => r.update(<SpendBars daily={daily} today="2026-10-31" periodMode="month" />));
  expect(text(r)).toContain('W5');
  expect(text(r)).toContain('Week 5 · 29–31 Oct ₹0');
});

it('inspects exact amounts and resets selection when the parent period changes', () => {
  mockReduce = true;
  const daily = [
    { date: '2026-10-05', totalMinor: 2650000 },
    { date: '2026-10-10', totalMinor: 13200 },
  ];
  const r = render(<SpendBars daily={daily} today="2026-10-10" />);
  const day = r.root.find(
    (n) =>
      n.props.onPress &&
      typeof n.props.accessibilityLabel === 'string' &&
      /Monday.*5.*October/.test(n.props.accessibilityLabel)
  );
  act(() => day.props.onPress());
  expect(text(r)).toContain('Mon, 5 Oct ₹26,500');
  expect(day.props.accessibilityState.selected).toBe(true);
  const picked = () =>
    String(
      r.root.find(
        (n) =>
          n.props.accessibilityRole === 'button' &&
          n.props.accessibilityState?.selected === true &&
          typeof n.props.accessibilityLabel === 'string' &&
          n.props.accessibilityLabel.includes('₹')
      ).props.accessibilityLabel
    );
  act(() => r.update(<SpendBars daily={daily} today="2026-10-31" periodMode="month" />));
  expect(picked()).toMatch(/Week 5 .*₹0/);
  const week = r.root.find((n) => n.props.onPress && n.props.accessibilityLabel?.startsWith('Week 2 of'));
  act(() => week.props.onPress());
  expect(picked()).toMatch(/Week 2 .*₹132/);
  expect(text(r)).toContain('Week 2 · 8–14 Oct ₹132');
  act(() => r.update(<SpendBars daily={daily} today="2026-10-10" />));
  expect(picked()).toMatch(/10 .*₹132/);
  act(() => r.update(<SpendBars daily={[]} today="2026-10-11" />));
  expect(picked()).toMatch(/11 .*₹0/);
});

it('stops the refresh badge on a new pull or a change to reduced motion', () => {
  const stop = jest.fn();
  const timing = jest.spyOn(Animated, 'timing').mockReturnValue({ start: jest.fn(), stop, reset: jest.fn() });
  const tree = render(<SuuRefreshBadge refreshing />);
  const update = (refreshing: boolean) =>
    act(() => {
      tree.update(<SuuRefreshBadge refreshing={refreshing} />);
    });
  update(false);
  expect(tree.toJSON()).not.toBeNull();
  update(true);
  expect(stop).toHaveBeenCalledTimes(1);
  expect(tree.toJSON()).toBeNull();
  update(false);
  mockReduce = true;
  update(false);
  expect(stop).toHaveBeenCalledTimes(2);
  expect(tree.toJSON()).toBeNull();
  mockReduce = false;
  update(false);
  expect(timing).toHaveBeenCalledTimes(2);
});
