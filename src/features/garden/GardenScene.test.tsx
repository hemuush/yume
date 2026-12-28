import { create, act } from 'react-test-renderer';
import { StyleSheet, Text } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { GardenScene } from './GardenScene';

jest.mock('@/components/SuuIllustration', () => ({ SuuIllustration: () => null }));

const days = [
  { date: '2026-10-01', streakDays: 0, tracked: true },
  { date: '2026-10-02', streakDays: 1, tracked: true },
  { date: '2026-10-03', streakDays: 4, tracked: true },
];
const render = (props: Partial<React.ComponentProps<typeof GardenScene>> = {}) => {
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(
      <GardenScene
        days={days}
        today="2026-10-03"
        note="4 days running. 3 more and it blooms."
        spentMinor={4800}
        goalMinor={8000}
        showSun
        suuPose="default"
        {...props}
      />
    );
  });
  return tree;
};
const texts = (tree: ReturnType<typeof create>) =>
  tree.root.findAllByType(Text).map((t) => [].concat(t.props.children as never).join(''));

describe('GardenScene', () => {
  it('names each day, its streak and Suu’s note', () => {
    const tree = render();
    const shown = texts(tree);
    expect(shown).toContain('Today');
    expect(shown).toEqual(expect.arrayContaining(['seed', '1 day', '4 days']));
    expect(shown.some((t) => t.includes('4 days running. 3 more and it blooms.'))).toBe(true);
    expect(
      tree.root.findAll((n) => n.props.accessibilityLabel === 'Today: Sapling, 4 day streak').length
    ).toBeGreaterThan(0);
    act(() => tree.unmount());
  });

  it('grows with the phone’s text size, so the note keeps clear of the plants', () => {
    const size = jest.spyOn(require('react-native'), 'useWindowDimensions');
    const height = (fontScale: number) => {
      size.mockReturnValue({ width: 393, height: 852, scale: 3, fontScale });
      const tree = render();
      const found = StyleSheet.flatten(tree.root.findByType(LinearGradient).props.style).height;
      act(() => tree.unmount());
      return found;
    };
    try {
      expect(height(1)).toBe(296);
      expect(height(2)).toBe(456);
      expect(height(3)).toBe(456);
    } finally {
      size.mockRestore();
    }
  });

  it('shows the sun with how much of today’s goal is used, and drops it while amounts are hidden', () => {
    const tree = render();
    expect(
      tree.root.findAll((n) => n.props.accessibilityLabel === 'Spent 60% of today’s goal').length
    ).toBeGreaterThan(0);
    act(() => tree.unmount());
    const over = render({ spentMinor: 12000 });
    expect(
      over.root.findAll((n) => n.props.accessibilityLabel === 'Spent 150% of today’s goal').length
    ).toBeGreaterThan(0);
    act(() => over.unmount());
    const hidden = render({ showSun: false });
    expect(hidden.root.findAll((n) => String(n.props.accessibilityLabel).startsWith('Spent ')).length).toBe(
      0
    );
    act(() => hidden.unmount());
  });
});
