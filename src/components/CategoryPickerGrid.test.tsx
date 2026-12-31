/**
 * The category picker: chips, or with a search the whole list as rows. A category the host marks as taken (a split's
 * other parts) shows faded, and a name is never cut at any text size.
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

function render(dimmedIds?: string[], searchable = false) {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(
      <CategoryPicker
        categories={cats}
        selectedId={null}
        onSelect={jest.fn()}
        dimmedIds={dimmedIds}
        searchable={searchable}
      />
    );
  });
  return r;
}
const tileOf = (r: ReactTestRenderer, name: string) =>
  r.root.find(
    (n) =>
      typeof n.props.onPress === 'function' &&
      n.props.style != null &&
      n.findAllByType(Text).some((t) => [t.props.children].flat().join('') === name)
  );

describe('category picker', () => {
  it('keeps subcategory discovery and search selection working in the list', () => {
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
    act(() => tileOf(tree, 'Food').props.onPress());
    const names = tree.root.findAllByType(Text).map((n) => [n.props.children].flat().join(''));
    // Right under the row that opened them.
    expect(names.indexOf('Coffee')).toBeGreaterThan(names.indexOf('Food'));
    expect(names.indexOf('Coffee')).toBeLessThan(names.indexOf('Groceries'));
    act(() => tree.root.findByType(TextInput).props.onChangeText('Coffee'));
    act(() => tileOf(tree, 'Coffee').props.onPress());
    expect(onSelect.mock.calls.map(([id]) => id)).toEqual(['c0', 'coffee']);
    expect(tree.root.findByType(TextInput).props.value).toBe('');
    act(() => tree.unmount());
  });

  it.each([
    [1, false],
    [2, false],
    [1, true],
    [2, true],
  ])('at text scale %s (list: %s) every name is whole: nothing shrinks or cuts it', (scale, searchable) => {
    textScale = scale;
    const r = render(undefined, searchable);
    for (const { name } of cats) {
      const label = tileOf(r, name).findAllByType(Text)[0];
      expect(label.props.numberOfLines).toBeUndefined();
      expect(label.props.adjustsFontSizeToFit).toBeFalsy();
    }
    act(() => r.unmount());
  });

  it('ticks the picked row and says it is selected', () => {
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(<CategoryPicker categories={cats} selectedId="c1" onSelect={jest.fn()} searchable />);
    });
    const ticks = (name: string) => tileOf(tree, name).findAll((n) => n.props.name === 'check').length;
    expect(ticks('Groceries')).toBeGreaterThan(0);
    expect(ticks('Food')).toBe(0);
    expect(tileOf(tree, 'Groceries').props.accessibilityState.selected).toBe(true);
    act(() => tree.unmount());
  });

  it('fades the categories the host marks as taken', () => {
    for (const searchable of [false, true]) {
      const r = render(['c1'], searchable);
      const faded = r.root.findAll((n) => n.type === View && flat(n.props.style).opacity === 0.35);
      const names = faded.flatMap((n) =>
        n.findAllByType(Text).map((t) => [t.props.children].flat().join(''))
      );
      // Icons are drawn as text too; only the category names matter here.
      const faint = cats.map((c) => c.name).filter((name) => names.includes(name));
      expect(faint).toEqual(['Groceries']);
      act(() => r.unmount());
    }
  });

  it('reads the New chip as what it makes', () => {
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(
        <CategoryPicker categories={cats} selectedId={null} onSelect={jest.fn()} onAddCategory={jest.fn()} />
      );
    });
    expect(tileOf(tree, '+ New').props.accessibilityLabel).toBe('New category');
    act(() => tree.unmount());
  });

  it('in quick mode shows a few chips with an All chip, keeps the picked category in the row, and opens the rest in a sheet', () => {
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
