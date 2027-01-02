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

describe('Home header, folded', () => {
  const headline = { label: 'Left after bills', amount: '₹28,317' };
  const plus = (r: ReactTestRenderer) =>
    r.root.findAll(
      (n) => n.props.accessibilityLabel === 'Add expense' && typeof n.props.onPress === 'function'
    );
  const hidden = (r: ReactTestRenderer, text: string) => {
    let node = r.root.findAllByType(Text).find((t) => [t.props.children].flat().includes(text))!.parent;
    while (node) {
      if (node.props.accessibilityElementsHidden != null) return node.props.accessibilityElementsHidden;
      node = node.parent;
    }
    return false;
  };

  it('keeps the large figure and a + for a new expense', () => {
    const onAdd = jest.fn();
    const onBrandPress = jest.fn();
    const r = render({ headline, fold: 180, folded: true, onAdd, onBrandPress });
    expect(texts(r)).toEqual(expect.arrayContaining(['Left after bills', '₹28,317']));
    expect(hidden(r, '₹28,317')).toBe(false);
    expect(hidden(r, 'Yume')).toBe(true);
    act(() => plus(r)[0].props.onPress());
    expect(onAdd).toHaveBeenCalledTimes(1);
    const figure = r.root.find(
      (n) => n.props.accessibilityLabel === 'Left after bills, ₹28,317. Back to top' && n.props.onPress
    );
    act(() => figure.props.onPress());
    expect(onBrandPress).toHaveBeenCalledTimes(1);
  });

  it('shows the name, not the figure, before the page is scrolled', () => {
    const r = render({ headline, fold: 180, folded: false });
    expect(hidden(r, '₹28,317')).toBe(true);
    expect(hidden(r, 'Yume')).toBe(false);
  });

  it('never folds with no figure to keep', () => {
    const r = render({ fold: 180, folded: true });
    expect(plus(r)).toHaveLength(0);
    expect(hidden(r, 'Yume')).toBe(false);
  });
});
