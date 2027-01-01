import { create, act } from 'react-test-renderer';
import { StyleSheet, Text } from 'react-native';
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
  it('leads with the streak as the page’s figure', () => {
    const figure = (points: typeof days) => {
      const tree = render({ days: points });
      const shown = texts(tree);
      act(() => tree.unmount());
      return shown[shown.indexOf('Streak') + 1];
    };
    expect(figure(days)).toBe('4 days');
    expect(figure(days.slice(0, 2))).toBe('1 day');
    expect(figure([])).toBe('–');
  });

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
      const found = StyleSheet.flatten(
        tree.root.findAllByProps({ testID: 'garden-scene' })[0].props.style
      ).minHeight;
      act(() => tree.unmount());
      return found;
    };
    try {
      expect(height(1)).toBe(276);
      expect(height(2)).toBe(436);
      expect(height(3)).toBe(436);
    } finally {
      size.mockRestore();
    }
  });
});
