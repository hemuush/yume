import { Text } from 'react-native';
import { act, create, ReactTestRenderer } from 'react-test-renderer';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => false }));
jest.mock('@/lib/haptics', () => ({ haptics: { tap: jest.fn() } }));
jest.mock('@expo/vector-icons/Feather', () => () => null);
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/theme/AccentContext', () => ({
  useAccent: () => ({ accent: '#8FCBFF', secondary: '#8FE8C8' }),
}));
jest.mock('@/components/AppHeader', () => ({ HeaderIconButton: () => null }));
jest.mock('./MonthPill', () => ({ MonthPill: () => null }));
jest.mock('@/components/YumeLogo', () => ({ YumeLogo: () => null }));

import { HomeHeader } from './HomeHeader';

function render(over: Partial<React.ComponentProps<typeof HomeHeader>> = {}) {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(
      <HomeHeader
        cursor={{ granularity: 'month', offset: 0 }}
        onChange={jest.fn()}
        userName="hemu"
        alertCount={2}
        {...over}
      />
    );
  });
  return r;
}
const texts = (r: ReactTestRenderer) =>
  r.root.findAllByType(Text).map((t) =>
    [t.props.children]
      .flat(Infinity)
      .filter((c) => typeof c === 'string')
      .join('')
  );

describe('Home header', () => {
  it('scrolls Home to the top when the Yume logo is tapped', () => {
    const onBrandPress = jest.fn();
    const r = render({ onBrandPress });
    const logo = r.root.find((n) => n.props.accessibilityLabel === 'Yume, scroll to top' && n.props.onPress);
    expect(logo.props.accessibilityRole).toBe('button');
    act(() => logo.props.onPress());
    expect(onBrandPress).toHaveBeenCalledTimes(1);
  });

  it('is only a picture and a name when nothing is given to do', () => {
    const r = render();
    expect(r.root.findAll((n) => n.props.accessibilityLabel === 'Yume, scroll to top')).toHaveLength(0);
    expect(texts(r)).toContain('Yume');
  });

  it('shows your initial, which opens You and Settings', () => {
    const r = render();
    expect(texts(r)).toContain('H');
    const you = r.root.find((n) => n.props.accessibilityLabel === 'You and Settings' && n.props.onPress);
    act(() => you.props.onPress());
    expect(require('expo-router').router.push).toHaveBeenCalledWith('/profile');
    act(() => r.unmount());
  });

  it('still offers You and Settings before a name is set', () => {
    const r = render({ userName: null });
    expect(
      r.root.findAll((n) => n.props.accessibilityLabel === 'You and Settings' && n.props.onPress).length
    ).toBeGreaterThan(0);
    act(() => r.unmount());
  });
});
