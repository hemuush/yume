import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';
import type { Category } from '@/types';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock('@/hooks/useCollapsingHeader', () => ({
  useCollapsingHeader: () => ({ headerHeight: 0, scrollRef: require('react').useRef(null) }),
}));
jest.mock('@/components/UndoToast', () => ({ useUndoToast: () => ({ show: jest.fn() }) }));
jest.mock('@/components/SkyHeader', () => ({
  SkyHeader: ({ actions }: { actions: unknown }) => actions,
  HeaderSummary: () => null,
}));
jest.mock('@/components/HomeWallpaper', () => ({ HomeWallpaper: () => null }));
jest.mock('@/components/ActionSheet', () => ({ ActionSheet: () => null }));
jest.mock('@/features/categories/AddCategoryModal', () => ({ AddCategoryModal: () => null }));
jest.mock('@/hooks/useScreenLoad', () => ({
  useScreenLoad: (load: () => Promise<void>) => {
    require('react').useEffect(() => {
      void load();
    }, [load]);
    return { loaded: true, hasData: true, loadError: null, reload: load };
  },
}));

const category = (id: string, kind: 'expense' | 'income', extra: Partial<Category> = {}): Category => ({
  id,
  name: id,
  kind,
  icon: 'tag',
  color: '#8FCBFF',
  parentId: null,
  archived: false,
  isSystem: false,
  isSensitive: false,
  sortOrder: 0,
  ...extra,
});
const mockCategories = [
  category('Food', 'expense'),
  category('Coffee', 'expense', { parentId: 'Food' }),
  category('Salary', 'income'),
  category('Old category', 'expense', { archived: true }),
];
const mockPush = jest.fn();
jest.mock('@/lib/pushOnce', () => ({ pushOnce: (href: string) => mockPush(href) }));
jest.mock('@/db/ledger', () => ({
  listCategories: async () => mockCategories,
  getCategoryUseCounts: async () => new Map([['Coffee', 3]]),
}));

import CategoriesScreen from '../../../app/categories';
import { CategorySection, CategoryTile } from './CategorySection';
import { AddCategoryModal } from './AddCategoryModal';
import { SheetTabs } from '@/components/SheetTabs';
import { AddButton } from '@/components/AddButton';
import { TextInput } from '@/components/Text';

async function render() {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<CategoriesScreen />);
  });
  return tree;
}

it('switches category types, counts parents separately and creates in the selected type', async () => {
  const tree = await render();
  expect(tree.root.findByType(CategorySection).props.cats.map((cat: Category) => cat.id)).toEqual([
    'Food',
    'Coffee',
  ]);
  expect(tree.root.findByType(SheetTabs).props.options).toEqual([
    { label: 'Expense · 1', value: 'expense' },
    { label: 'Income · 1', value: 'income' },
  ]);
  act(() => tree.root.findByType(SheetTabs).props.onChange('income'));
  expect(tree.root.findByType(CategorySection).props.cats.map((cat: Category) => cat.id)).toEqual(['Salary']);
  act(() => tree.root.findByType(AddButton).props.onPress());
  const form = tree.root
    .findAllByType(AddCategoryModal)
    .find((n) => n.props.category === null && n.props.visible);
  expect(form?.props.initialKind).toBe('income');
});

it('keeps archived categories reachable alongside either type', async () => {
  const tree = await render();
  act(() => tree.root.findByType(SheetTabs).props.onChange('income'));
  act(() =>
    tree.root
      .find(
        (node) =>
          node.props.accessibilityLabel === 'Show archived categories' &&
          typeof node.props.onPress === 'function'
      )
      .props.onPress()
  );
  expect(tree.root.findAllByType(CategoryTile).some((n) => n.props.category.id === 'Old category')).toBe(
    true
  );
  expect(tree.root.findAllByType(Text).some((n) => n.props.children === 'Archived')).toBe(true);
  expect(tree.root.findAllByType(CategorySection)).toHaveLength(0);
  act(() =>
    tree.root
      .find(
        (node) =>
          node.props.accessibilityLabel === 'Show active categories' &&
          typeof node.props.onPress === 'function'
      )
      .props.onPress()
  );
  expect(tree.root.findByType(SheetTabs).props.value).toBe('income');
});

it('finds a subcategory directly, shows its parent and opens its page', async () => {
  const tree = await render();
  act(() => tree.root.findByType(TextInput).props.onChangeText('COF'));
  const tile = tree.root.findByType(CategoryTile);
  expect(tile.props.category.id).toBe('Coffee');
  expect(tile.props.context).toBe('Food');
  act(() => tile.props.onPress(tile.props.category));
  expect(mockPush).toHaveBeenCalledWith('/category/Coffee');
});

it('counts a found parent’s subcategory entries as its own use', async () => {
  const tree = await render();
  act(() => tree.root.findByType(TextInput).props.onChangeText('food'));
  expect(tree.root.findByType(CategoryTile).props).toMatchObject({ category: { id: 'Food' }, uses: 3 });
});

it('searches both types, saying which one a result is in', async () => {
  const tree = await render();
  act(() => tree.root.findByType(TextInput).props.onChangeText('sal'));
  const tile = tree.root.findByType(CategoryTile);
  expect(tile.props.category.id).toBe('Salary');
  expect(tile.props.context).toBe('Income');
});

it('starts a new category under the parent it was added from', async () => {
  const tree = await render();
  act(() =>
    tree.root.findByType(CategorySection).props.onAddSub(mockCategories.find((c) => c.id === 'Food'))
  );
  const form = tree.root
    .findAllByType(AddCategoryModal)
    .find((n) => n.props.category === null && n.props.visible);
  expect(form?.props.initialParentId).toBe('Food');
});
