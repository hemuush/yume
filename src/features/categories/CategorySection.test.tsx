/**
 * The Categories tile grid: every top-level category in one A-Z grid, a parent's pills open in a panel under its
 * row, a childless tile edits straight away, and long press goes to the manage menu.
 */
import { create, act, ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';
import type { Category } from '@/types';

jest.setTimeout(30000);
jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());

import { CategorySection } from './CategorySection';

const cat = (id: string, name: string, parentId: string | null = null): Category =>
  ({
    id,
    name,
    icon: 'tag',
    color: '#FFB4A2',
    kind: 'expense',
    parentId,
    archived: false,
    isSystem: false,
    isSensitive: false,
  }) as Category;

const cats = [
  cat('food', 'Food & Dining'),
  cat('rent', 'Rent'),
  cat('travel', 'Transportation & Travel Costs'),
  cat('gifts', 'Gifts'),
  cat('health', 'Health'),
  cat('swiggy', 'Swiggy', 'food'),
  cat('cafes', 'Cafes', 'food'),
];

const texts = (tree: ReactTestRenderer) =>
  tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));
const pressable = (tree: ReactTestRenderer, label: string) =>
  tree.root.find((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function');

async function render(onEdit = jest.fn(), onManage = jest.fn(), extra: Record<string, unknown> = {}) {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<CategorySection cats={cats} onEdit={onEdit} onManage={onManage} {...extra} />);
  });
  return { tree, onEdit, onManage };
}

beforeAll(async () => {
  await render();
}, 120000);

describe('Categories · tile grid', () => {
  it('lists only top-level categories, in the order given, with long names left whole and wrapping', async () => {
    const { tree } = await render();
    const shown = texts(tree);
    expect(shown).toContain('Food & Dining');
    expect(shown).toContain('Transportation & Travel Costs');
    expect(shown).not.toContain('Swiggy');

    const name = tree.root
      .findAllByType(Text)
      .find((t) => t.props.children === 'Transportation & Travel Costs');
    expect(name).toBeDefined();
    expect(name?.props.numberOfLines).toBeUndefined();
  });

  it('labels a parent with its subcategory count and edits a childless tile on tap', async () => {
    const { tree, onEdit } = await render();
    expect(pressable(tree, 'Food & Dining, 2 subcategories')).toBeTruthy();
    expect(texts(tree)).toContain('2 subcategories'); // one quiet line, no separate badge
    act(() => pressable(tree, 'Rent').props.onPress());
    expect(onEdit).toHaveBeenCalledWith(expect.objectContaining({ id: 'rent' }));
  });

  it('opens a parent into a panel of its pills instead of editing, and closes it on a second tap', async () => {
    const { tree, onEdit } = await render();
    const label = 'Food & Dining, 2 subcategories';
    expect(texts(tree)).not.toContain('Swiggy');

    act(() => pressable(tree, label).props.onPress());
    expect(onEdit).not.toHaveBeenCalled();
    expect(texts(tree)).toEqual(expect.arrayContaining(['Swiggy', 'Cafes']));
    expect(pressable(tree, label).props.accessibilityState).toEqual({ expanded: true });

    // It leaves the tree once it has glided shut.
    jest.useFakeTimers();
    try {
      act(() => pressable(tree, label).props.onPress());
      act(() => jest.advanceTimersByTime(1000));
      expect(texts(tree)).not.toContain('Swiggy');
    } finally {
      jest.useRealTimers();
    }
  });

  it('edits the parent from the panel header and a subcategory from its row', async () => {
    const { tree, onEdit } = await render();
    act(() => pressable(tree, 'Food & Dining, 2 subcategories').props.onPress());

    act(() => pressable(tree, 'Edit Food & Dining').props.onPress());
    expect(onEdit).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'food' }));

    act(() => pressable(tree, 'Cafes').props.onPress());
    expect(onEdit).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'cafes' }));
  });

  it('keeps long press as a shortcut to manage a category or subcategory', async () => {
    const { tree, onManage } = await render();
    act(() => pressable(tree, 'Rent').props.onLongPress());
    expect(onManage).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'rent' }));

    act(() => pressable(tree, 'Food & Dining, 2 subcategories').props.onPress());
    act(() => pressable(tree, 'Swiggy').props.onLongPress());
    expect(onManage).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'swiggy' }));
  });
});

it('offers a visible parent options button without holding the tile', async () => {
  const { tree, onManage, onEdit } = await render();
  act(() => pressable(tree, 'Food & Dining, 2 subcategories').props.onPress());
  act(() => pressable(tree, 'More options for Food & Dining').props.onPress());
  expect(onManage).toHaveBeenCalledWith(expect.objectContaining({ id: 'food' }));
  expect(onEdit).not.toHaveBeenCalled();
  expect(texts(tree)).toContain('Edit Food & Dining');
});

it('offers separate edit and manage targets on a subcategory', async () => {
  const { tree, onEdit, onManage } = await render();
  act(() => pressable(tree, 'Food & Dining, 2 subcategories').props.onPress());
  act(() => pressable(tree, 'More options for Swiggy').props.onPress());
  expect(onManage).toHaveBeenCalledWith(expect.objectContaining({ id: 'swiggy' }));
  expect(onEdit).not.toHaveBeenCalled();
  act(() => tree.unmount());
});

it('opens a parent’s panel under its own row of cards, before the next row', async () => {
  const { tree } = await render();
  act(() => pressable(tree, 'Food & Dining, 2 subcategories').props.onPress());
  const shown = texts(tree);
  const next = shown.indexOf('Transportation & Travel Costs');
  expect(shown.indexOf('Swiggy')).toBeLessThan(next);
  expect(shown.indexOf('Cafes')).toBeLessThan(next);
  act(() => tree.unmount());
});

describe('Categories · use and adding under a parent', () => {
  const counts = new Map([
    ['food', 3],
    ['swiggy', 4],
    ['rent', 1],
  ]);
  it('runs most used first, a parent counting its subcategories, and folds the unused away', async () => {
    const { tree } = await render(jest.fn(), jest.fn(), { useCounts: counts });
    const shown = texts(tree);
    expect(shown).toEqual(expect.arrayContaining(['7 entries · 2 inside', '1 entry']));
    expect(shown.indexOf('Food & Dining')).toBeLessThan(shown.indexOf('Rent'));
    expect(shown).not.toContain('Gifts');
    const fold = tree.root.find(
      (n) =>
        n.props.accessibilityState?.expanded === false &&
        typeof n.props.onPress === 'function' &&
        !n.props.accessibilityLabel
    );
    act(() => fold.props.onPress());
    expect(texts(tree)).toEqual(expect.arrayContaining(['Gifts', 'Health', 'Unused']));
  });
  it('says nothing about use when the counts could not be read', async () => {
    const { tree } = await render();
    expect(texts(tree).some((t) => /entr|Unused/.test(t))).toBe(false);
  });
  it('adds a subcategory from the end of a parent’s open panel', async () => {
    const onAddSub = jest.fn();
    const { tree } = await render(jest.fn(), jest.fn(), { onAddSub });
    act(() => pressable(tree, 'Food & Dining, 2 subcategories').props.onPress());
    act(() => pressable(tree, 'Add subcategory').props.onPress());
    expect(onAddSub).toHaveBeenCalledWith(expect.objectContaining({ id: 'food' }));
  });
});
