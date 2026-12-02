import { StyleSheet } from 'react-native';
import { act, create, ReactTestRenderer } from 'react-test-renderer';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => false }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/theme/AccentContext', () => ({
  useAccent: () => ({ accent: '#8FCBFF', secondary: '#8FE8C8' }),
}));
const mockIconButton = jest.fn((_props: unknown) => null);
jest.mock('@/components/AppHeader', () => ({
  HeaderIconButton: (props: unknown) => mockIconButton(props),
  HeaderUserButton: () => null,
}));
const mockMonthPill = jest.fn((_props: unknown) => null);
jest.mock('./MonthPill', () => ({ MonthPill: (props: unknown) => mockMonthPill(props) }));
jest.mock('./WrapButton', () => ({ WrapButton: () => null }));
jest.mock('@/components/YumeLogo', () => ({ YumeLogo: () => null }));

import { HomeHeader } from './HomeHeader';

function render(over: Partial<React.ComponentProps<typeof HomeHeader>> = {}) {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(
      <HomeHeader
        cursor={{ granularity: 'month', offset: 0 }}
        onChange={jest.fn()}
        alertCount={2}
        scrollY={{ value: 0 } as never}
        onHeight={jest.fn()}
        {...over}
      />
    );
  });
  return r;
}
describe('Home header', () => {
  it('scrolls Home to the top when the Yume mark is tapped', () => {
    const onBrandPress = jest.fn();
    const r = render({ onBrandPress });
    const logo = r.root.find((n) => n.props.accessibilityLabel === 'Yume, scroll to top' && n.props.onPress);
    expect(logo.props.accessibilityRole).toBe('button');
    act(() => logo.props.onPress());
    expect(onBrandPress).toHaveBeenCalledTimes(1);
  });

  it('is only a picture when nothing is given to do', () => {
    const r = render();
    expect(r.root.findAll((n) => n.props.accessibilityLabel === 'Yume, scroll to top')).toHaveLength(0);
  });

  it('shows the period it is on, and changes it from there', () => {
    const onChange = jest.fn();
    render({ cursor: { granularity: 'month', offset: -2 }, onChange });
    const props = mockMonthPill.mock.calls.at(-1)![0] as { cursor: unknown; onChange: unknown };
    expect(props.cursor).toEqual({ granularity: 'month', offset: -2 });
    expect(props.onChange).toBe(onChange);
  });

  it('puts what needs you on the bell as a count', () => {
    render({ alertCount: 3 });
    expect(mockIconButton.mock.calls.at(-1)![0]).toMatchObject({
      icon: 'bell',
      count: 3,
      label: 'Alerts, 3',
    });
  });

  it('reports its height so the page can start under it, and draws no edge until the page scrolls', () => {
    const onHeight = jest.fn();
    const r = render({ onHeight });
    const root = r.root.findAll((n) => typeof n.props.onLayout === 'function')[0];
    act(() => root.props.onLayout({ nativeEvent: { layout: { height: 58 } } }));
    expect(onHeight).toHaveBeenCalledWith(58);
    const edge = r.root.findAll((n) => n.props.pointerEvents === 'none' && Array.isArray(n.props.style))[0];
    expect(StyleSheet.flatten(edge.props.style).opacity).toBe(0);
  });
});
