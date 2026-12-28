/**
 * The category grid fills its width with equal columns (no lopsided last row), and a category the host
 * marks as taken (a split's other parts) shows faded.
 */
import { Text, TextInput, View } from 'react-native';
import { create, act, ReactTestRenderer } from 'react-test-renderer';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/lib/haptics', () => ({ haptics: { tap: jest.fn() } }));
jest.mock('react-native-keyboard-controller', () => ({
  KeyboardAvoidingView: ({ children }: { children: React.ReactNode }) => children,
  KeyboardAwareScrollView: ({ children }: { children: React.ReactNode }) => children,
  KeyboardEvents: { addListener: () => ({ remove: () => {} }) },
  useReanimatedKeyboardAnimation: () => ({ height: { get: () => 0 } }),
  useKeyboardState: () => false,
}));

import { CategoryPicker } from './CategoryPicker';
import { Category } from '@/types';

const cats = ['Food', 'Groceries', 'Transport', 'Shopping', 'Health', 'Fun', 'Rent'].map((name, i) => ({
  id: `c${i}`,
  name,
  kind: 'expense',
  icon: 'tag',
  color: '#8FCBFF',
  parentId: null,
  archived: false,
})) as Category[];

const flat = (style: unknown) => Object.assign({}, ...[style].flat(Infinity).filter(Boolean));

let textScale = 1;
beforeEach(() => {
  textScale = 1;
  jest
    .spyOn(require('react-native'), 'useWindowDimensions')
    .mockImplementation(() => ({ width: 411, height: 800, fontScale: textScale, scale: 1 }));
});
afterEach(() => jest.restoreAllMocks());

function render(dimmedIds?: string[]) {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(
      <CategoryPicker categories={cats} selectedId={null} onSelect={jest.fn()} dimmedIds={dimmedIds} />
    );
  });
  // The grid measures itself: 371 px wide, as on a 411 dp phone with 20 px margins.
  const grid = r.root.find((n) => n.type === View && typeof n.props.onLayout === 'function');
  act(() => grid.props.onLayout({ nativeEvent: { layout: { width: 371, height: 0, x: 0, y: 0 } } }));
  return r;
}
const tileOf = (r: ReactTestRenderer, name: string) =>
  r.root.find(
    (n) =>
      typeof n.props.onPress === 'function' &&
      n.props.style != null &&
      n.findAllByType(Text).some((t) => t.props.children === name)
  );

describe('category grid', () => {
  it('keeps subcategory discovery and search selection working in the grid', () => {
    const onSelect = jest.fn();
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(
        <CategoryPicker
          categories={[...cats, { ...cats[0], id: 'coffee', name: 'Coffee', parentId: 'c0' }]}
          selectedId={null}
          onSelect={onSelect}
          searchable
        />
      );
    });
    const grid = tree.root.find((n) => n.type === View && typeof n.props.onLayout === 'function');
    act(() => grid.props.onLayout({ nativeEvent: { layout: { width: 415, height: 0, x: 0, y: 0 } } }));
    expect(flat(tileOf(tree, 'Food').props.style).width).toBe(103);
    act(() => tileOf(tree, 'Food').props.onPress());
    const names = tree.root.findAllByType(Text).map((n) => [n.props.children].flat().join(''));
    expect(names.indexOf('Coffee')).toBeGreaterThan(names.indexOf('Shopping'));
    expect(names.indexOf('Coffee')).toBeLessThan(names.indexOf('Health'));
    act(() => tree.root.findByType(TextInput).props.onChangeText('Coffee'));
    act(() => tileOf(tree, 'Coffee').props.onPress());
    expect(onSelect.mock.calls.map(([id]) => id)).toEqual(['c0', 'coffee']);
    expect(tree.root.findByType(TextInput).props.value).toBe('');
    act(() => tree.unmount());
  });

  it('keeps three columns on a narrow grid', () => {
    const r = render();
    expect(flat(tileOf(r, 'Food').props.style).width).toBe(92);
    const grid = r.root.find((n) => n.type === View && typeof n.props.onLayout === 'function');
    act(() => grid.props.onLayout({ nativeEvent: { layout: { width: 284, height: 0, x: 0, y: 0 } } }));
    expect(flat(tileOf(r, 'Food').props.style).width).toBe(94);
  });
  it('splits the width into equal columns', () => {
    const r = render();
    // 371 / 80 → 4 columns of 92 px.
    expect(flat(tileOf(r, 'Food').props.style).width).toBe(92);
    expect(flat(tileOf(r, 'Rent').props.style).width).toBe(92);
  });

  it('fits all columns within the measured width on fractional-density screens', () => {
    const r = render();
    const grid = r.root.find((n) => n.type === View && typeof n.props.onLayout === 'function');
    const width = 404.8;
    act(() => grid.props.onLayout({ nativeEvent: { layout: { width, height: 0, x: 0, y: 0 } } }));
    const tileWidth = flat(tileOf(r, 'Food').props.style).width;
    expect(tileWidth).toBe(101);
    expect(tileWidth * 4).toBeLessThanOrEqual(width);
    act(() => r.unmount());
  });

  it.each([
    [1.3, 92],
    [1.5, 123],
    [2, 185],
  ])(
    'at text scale %s a column is %i px: past 130% the names stop shrinking, so they get wider columns',
    (scale, width) => {
      textScale = scale;
      const r = render();
      expect(flat(tileOf(r, 'Food').props.style).width).toBe(width);
    }
  );

  it('fades the categories the host marks as taken', () => {
    const r = render(['c1']);
    // The tile's contents (icon and name), which carry the fade.
    const body = (name: string) =>
      flat(
        tileOf(r, name).findAll((n) => n.type === View && flat(n.props.style).alignSelf === 'stretch')[0]
          .props.style
      );
    expect(body('Groceries').opacity).toBe(0.35);
    expect(body('Food').opacity).toBeUndefined();
  });

  it('reads the New tile as what it makes', () => {
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(
        <CategoryPicker categories={cats} selectedId={null} onSelect={jest.fn()} onAddCategory={jest.fn()} />
      );
    });
    expect(tileOf(tree, 'New').props.accessibilityLabel).toBe('New category');
    act(() => tree.unmount());
  });

  it('in quick mode shows a short row with an All tile, keeps the picked category in the row, and opens the rest in a sheet', () => {
    const onSelect = jest.fn();
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(
        <CategoryPicker categories={cats} selectedId="c6" onSelect={onSelect} quick searchable />
      );
    });
    const labels = () =>
      tree.root
        .findAll(
          (n) => n.props.accessibilityRole === 'button' && typeof n.props.accessibilityLabel === 'string'
        )
        .map((n) => n.props.accessibilityLabel);
    // Rent is the seventh category yet stays visible because it is picked; the second-to-last of the first four makes room.
    expect(labels()).toEqual(
      expect.arrayContaining(['Food', 'Groceries', 'Transport', 'Rent', 'All categories'])
    );
    expect(labels()).not.toContain('Shopping');
    const all = tree.root.find((n) => n.props.accessibilityLabel === 'All categories' && n.props.onPress);
    act(() => all.props.onPress());
    expect(tree.root.find((n) => n.props.title === 'All categories').props.visible).toBe(true);
    act(() => tree.unmount());
  });
});
