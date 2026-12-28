import { StyleSheet, Text } from 'react-native';
import { act, create, ReactTestRenderer } from 'react-test-renderer';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => false }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/theme/AccentContext', () => ({
  useAccent: () => ({ accent: '#8FCBFF', secondary: '#8FE8C8' }),
}));
jest.mock('@/components/AppHeader', () => ({ HeaderIconButton: () => null }));
jest.mock('@/components/SkyBackdrop', () => ({ SkyBackdrop: () => null }));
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
        scrollY={{ value: 0 } as never}
        onHeight={jest.fn()}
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

  it('greets by name with the date, left-aligned', () => {
    const r = render();
    const all = texts(r).join(' ');
    expect(all).toContain('hemu');
    for (const t of r.root.findAllByType(Text)) {
      expect(StyleSheet.flatten(t.props.style)?.textAlign).not.toBe('center');
    }
  });

  it('changes the greeting as the day goes on, without being drawn again from outside', () => {
    jest.useFakeTimers({ now: new Date(2026, 9, 22, 11, 59) });
    try {
      const tree = render();
      expect(texts(tree).join(' ')).toContain('morning');
      act(() => jest.advanceTimersByTime(61_000));
      expect(texts(tree).join(' ')).toContain('afternoon');
      act(() => jest.advanceTimersByTime(5 * 60 * 60 * 1000));
      expect(texts(tree).join(' ')).toContain('evening');
      act(() => tree.unmount());
    } finally {
      jest.useRealTimers();
    }
  });

  it('lets the greeting wrap when the viewport is narrow or text is enlarged', () => {
    const dimensions = jest.spyOn(require('react-native'), 'useWindowDimensions');
    dimensions.mockReturnValue({ width: 390, height: 800, scale: 3, fontScale: 1.5 });
    const tree = render({ userName: 'A longer profile name' });
    try {
      const greeting = tree.root
        .findAllByType(Text)
        .find((text) => /^Good \w+, A longer profile name\.$/.test(String(text.props.children)));
      expect(greeting).toBeDefined();
      expect(greeting?.props.numberOfLines).toBeUndefined();
    } finally {
      act(() => tree.unmount());
      dimensions.mockRestore();
    }
  });
});

it('balances the Home list inset before the first native measure', () => {
  const onHeight = jest.fn();
  const tree = render({ listInset: 118, onHeight });
  const header = tree.root.findAll((n) => typeof n.props.onLayout === 'function')[0];
  const style = StyleSheet.flatten(header.props.style);
  expect(style.position).not.toBe('absolute');
  expect(style.marginBottom).toBe(-118);
  act(() => header.props.onLayout({ nativeEvent: { layout: { height: 128 } } }));
  act(() => header.props.onLayout({ nativeEvent: { layout: { height: 0 } } }));
  expect(onHeight.mock.calls).toEqual([[128]]);
  act(() => tree.unmount());
});
