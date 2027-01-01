/** The selectable pill: a button that reports whether it is selected, with a 48dp touch target, on any hex colour. */
import { create, act, ReactTestRenderer } from 'react-test-renderer';
import { StyleSheet } from 'react-native';
import { theme } from '@/constants/theme';
import { applyScheme } from '@/theme/scheme';
import { Chip } from './Chip';
import { Text } from './Text';

function render(props: Partial<React.ComponentProps<typeof Chip>> = {}) {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<Chip label="Food" active={false} onPress={() => {}} {...props} />);
  });
  return tree;
}
// The outermost node carrying the role: the Animated wrapper, which holds the props Chip passes down.
const pressable = (tree: ReactTestRenderer) =>
  tree.root.findAll((n) => n.props.accessibilityRole === 'button')[0];

describe('Chip', () => {
  it('is a button that reports taps', () => {
    const onPress = jest.fn();
    const tree = render({ onPress });
    expect(pressable(tree).props.accessibilityRole).toBe('button');
    act(() => pressable(tree).props.onPress());
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('says whether it is selected', () => {
    expect(pressable(render({ active: false })).props.accessibilityState).toEqual({ selected: false });
    expect(pressable(render({ active: true })).props.accessibilityState).toEqual({ selected: true });
  });

  it('lifts its ~30dp pill to a 48dp touch target', () => {
    const { top, bottom } = pressable(render()).props.hitSlop;
    expect(30 + top + bottom).toBeGreaterThanOrEqual(48);
  });

  const fill = (props: Partial<React.ComponentProps<typeof Chip>>) =>
    StyleSheet.flatten(pressable(render(props)).props.style).backgroundColor;

  it('is white on the page and takes the page’s colour on a white tile, in both colour modes', () => {
    for (const mode of ['dark', 'light'] as const) {
      applyScheme(mode);
      expect(fill({})).toBe(theme.colors.surface);
      expect(fill({ onTile: true })).toBe(theme.colors.background);
      expect(fill({ onTile: true, active: true })).toBe(theme.colors.picked);
    }
  });

  it.each(['#FFA8CE', '#fa8', '#FFA8CE80', 'not a colour'])(
    'fills with the logo’s sky when picked whatever the category’s own colour (%s)',
    (color) => {
      const chip = render({ active: true, activeBorderColor: color, icon: 'tag' });
      expect(StyleSheet.flatten(pressable(chip).props.style).backgroundColor).toBe(theme.colors.picked);
      expect(StyleSheet.flatten(chip.root.findByType(Text).props.style).color).toBe(theme.colors.onPicked);
    }
  );
});
