/** The category sheet: creating, editing, one-level nesting, the built-in category rules, and failures. */
import { create, act, ReactTestRenderer } from 'react-test-renderer';
import { Text, StyleSheet } from 'react-native';

jest.setTimeout(120000);

const mockCreate = jest.fn(async (..._a: unknown[]) => undefined as unknown);
const mockUpdate = jest.fn(async (..._a: unknown[]) => undefined as unknown);
jest.mock('@/db/ledger', () => ({
  createCategory: (...a: unknown[]) => mockCreate(...a),
  updateCategory: (...a: unknown[]) => mockUpdate(...a),
}));
jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/components/ModalSheet', () => ({
  ModalSheet: ({ children, footer }: { children: unknown; footer?: unknown }) =>
    require('react').createElement(require('react').Fragment, null, children, footer),
  SheetLink: (p: object) => require('react').createElement(require('react-native').Pressable, p),
}));
function mockStub(testID: string) {
  return (p: { error?: string | null }) =>
    require('@/test-support/withFieldError').withFieldError(
      p,
      require('react').createElement(require('react-native').View, { testID, ...p })
    );
}
jest.mock('@/components/FormInput', () => ({ FormInput: mockStub('name') }));
jest.mock('@/components/SheetTabs', () => ({ SheetTabs: mockStub('kind') }));
jest.mock('@/components/ToggleSwitch', () => ({ ToggleSwitch: mockStub('sensitive') }));
jest.mock('@/components/CategoryIcon', () => ({ CategoryIcon: () => null }));

import { AddCategoryModal } from './AddCategoryModal';
import { PrimaryButton } from '@/components/PrimaryButton';
import { CategoryGlyph } from '@/components/CategoryGlyph';
import { SheetLink } from '@/components/ModalSheet';
import { CATEGORY_COLOR_PALETTE } from '@/constants/theme';
import { CATEGORY_ICON_CHOICES } from '@/constants/categories';
import { showAlert } from '@/components/AppDialog';
import type { Category } from '@/types';

const cat = (over: Partial<Category> & Pick<Category, 'id' | 'name'>) =>
  ({
    kind: 'expense',
    parentId: null,
    icon: CATEGORY_ICON_CHOICES[2],
    color: CATEGORY_COLOR_PALETTE[3],
    archived: false,
    sortOrder: 0,
    isSensitive: false,
    isSystem: false,
    ...over,
  }) as Category;

const food = cat({ id: 'food', name: 'Test Food' });
const eatOut = cat({ id: 'eatout', name: 'Test Eating out', parentId: 'food' });
const salary = cat({ id: 'salary', name: 'Test Salary', kind: 'income' });
const all = [food, eatOut, salary];

const mounted: ReactTestRenderer[] = [];
const byId = (t: ReactTestRenderer, id: string) => t.root.findByProps({ testID: id });
const texts = (t: ReactTestRenderer) =>
  t.root.findAllByType(Text).map((n) => [].concat(n.props.children).join(''));
const pressable = (t: ReactTestRenderer, label: string) =>
  t.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0];
const parentChoices = (t: ReactTestRenderer) => [
  ...new Set(
    t.root
      .findAll((n) => n.props.accessibilityRole === 'radio')
      .map((n) => n.props.accessibilityLabel as string)
  ),
];

/** The folded parent picker: its choices are only drawn once it is opened, so look for the control itself. */
const hasParentPicker = (t: ReactTestRenderer) =>
  ['Parent category (optional)', 'Move to another category'].some((label) => !!pressable(t, label));

const element = (visible: boolean, category: Category | null, extra: object = {}) => (
  <AddCategoryModal
    visible={visible}
    category={category}
    allCategories={all}
    onClose={jest.fn()}
    onSaved={jest.fn()}
    {...extra}
  />
);
async function render(category: Category | null = null, extra: object = {}) {
  const onSaved = jest.fn();
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(element(true, category, { onSaved, ...extra }));
  });
  mounted.push(tree);
  return { tree, onSaved };
}
const save = (t: ReactTestRenderer) =>
  act(async () => {
    await t.root.findByType(PrimaryButton).props.onPress();
  });
const field = (t: ReactTestRenderer, label: string) =>
  t.root.findAllByProps({ testID: 'name' }).find((n) => n.props.label === label)!;
const type = (t: ReactTestRenderer, name: string) =>
  act(async () => field(t, 'Name').props.onChangeText(name));
/** The icon in the disc beside the name: the sheet's one live preview of the picked colour and icon. */
const preview = (t: ReactTestRenderer) => byId(t, 'preview').findByType(CategoryGlyph).props.name;
const COFFEE = '\u2615';

afterEach(() => {
  act(() => mounted.splice(0).forEach((t) => t.unmount()));
  mockCreate.mockReset();
  mockUpdate.mockReset();
  mockCreate.mockImplementation(async () => undefined);
  mockUpdate.mockImplementation(async () => undefined);
});

describe('AddCategoryModal — new category', () => {
  it('needs a name before it saves', async () => {
    const { tree, onSaved } = await render();
    await save(tree);
    expect(texts(tree)).toContain('Enter a name');
    expect(mockCreate).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('creates an expense with the first colour and icon unless told otherwise', async () => {
    const { tree, onSaved } = await render();
    await type(tree, '  Pet Care  ');
    await save(tree);
    expect(mockCreate.mock.calls[0][0]).toEqual({
      name: 'Pet Care',
      kind: 'expense',
      color: CATEGORY_COLOR_PALETTE[0],
      icon: CATEGORY_ICON_CHOICES[0],
      parentId: null,
      isSensitive: false,
    });
    expect(onSaved).toHaveBeenCalledTimes(1);
  });

  it('sends the chosen type, colour, icon and sensitivity', async () => {
    const { tree } = await render();
    await type(tree, 'Side income');
    act(() => byId(tree, 'kind').props.onChange('income'));
    act(() => pressable(tree, `Colour 3 of ${CATEGORY_COLOR_PALETTE.length}`).props.onPress());
    act(() => pressable(tree, `${CATEGORY_ICON_CHOICES[1].replace(/-/g, ' ')} icon`).props.onPress());
    act(() => byId(tree, 'sensitive').props.onChange(true));
    await save(tree);
    expect(mockCreate.mock.calls[0][0]).toEqual({
      name: 'Side income',
      kind: 'income',
      color: CATEGORY_COLOR_PALETTE[2],
      icon: CATEGORY_ICON_CHOICES[1],
      parentId: null,
      isSensitive: true,
    });
  });

  it('offers only top-level categories of the same type as a parent, and forgets one when the type changes', async () => {
    const { tree } = await render();
    expect(parentChoices(tree)).toEqual([]);
    act(() => pressable(tree, 'Parent category (optional)').props.onPress());
    expect(parentChoices(tree)).toEqual(['No parent category', 'Inside Test Food']);

    await type(tree, 'Snacks');
    act(() => pressable(tree, 'Inside Test Food').props.onPress());
    expect(pressable(tree, 'Inside Test Food').props.accessibilityState).toMatchObject({ selected: true });

    act(() => byId(tree, 'kind').props.onChange('income'));
    expect(parentChoices(tree)).toEqual(['No parent category', 'Inside Test Salary']);
    expect(pressable(tree, 'No parent category').props.accessibilityState).toMatchObject({ selected: true });
    await save(tree);
    expect(mockCreate.mock.calls[0][0]).toEqual(expect.objectContaining({ kind: 'income', parentId: null }));
  });

  it('saves a subcategory under the parent that was picked', async () => {
    const { tree } = await render();
    act(() => pressable(tree, 'Parent category (optional)').props.onPress());
    await type(tree, 'Snacks');
    act(() => pressable(tree, 'Inside Test Food').props.onPress());
    await save(tree);
    expect(mockCreate.mock.calls[0][0]).toEqual(expect.objectContaining({ parentId: 'food' }));
  });

  it('shows a failure, stays open and does not report success', async () => {
    mockCreate.mockRejectedValueOnce(new Error('disk full'));
    const { tree, onSaved } = await render();
    await type(tree, 'Pet Care');
    await save(tree);
    expect(texts(tree)).toContain('disk full');
    expect(onSaved).not.toHaveBeenCalled();
    expect(tree.root.findByType(PrimaryButton).props.disabled).toBe(false);
  });

  it('starts blank every time it opens', async () => {
    const { tree } = await render();
    await type(tree, 'Pet Care');
    act(() => byId(tree, 'sensitive').props.onChange(true));
    act(() => tree.update(element(false, null)));
    act(() => tree.update(element(true, null)));
    expect(byId(tree, 'name').props.value).toBe('');
    expect(byId(tree, 'sensitive').props.value).toBe(false);
  });

  it('starts with the type selected on the categories screen', async () => {
    const { tree } = await render(null, { initialKind: 'income' });
    expect(byId(tree, 'kind').props.value).toBe('income');
    await type(tree, 'Freelancing');
    await save(tree);
    expect(mockCreate.mock.calls[0][0]).toEqual(expect.objectContaining({ kind: 'income' }));
  });

  it('keeps color and icon targets at least 44dp on a narrow sheet', async () => {
    const { tree } = await render();
    for (const label of [`Colour 1 of ${CATEGORY_COLOR_PALETTE.length}`, 'tag icon']) {
      const style = StyleSheet.flatten(pressable(tree, label).props.style({ pressed: false }));
      expect(style.width).toBeGreaterThanOrEqual(44);
      expect(style.height).toBeGreaterThanOrEqual(44);
      expect(style.width * 5 + 8 * 4).toBeLessThanOrEqual(254);
    }
  });

  it('offers the whole built-in icon list: the first 24 at once, the rest under Browse all icons', async () => {
    const { tree } = await render();
    expect(CATEGORY_ICON_CHOICES.length).toBe(142);
    expect(new Set(CATEGORY_ICON_CHOICES).size).toBe(CATEGORY_ICON_CHOICES.length);
    const label = (name: string) => `${name.replace(/-/g, ' ')} icon`;
    for (const name of CATEGORY_ICON_CHOICES.slice(0, 24)) expect(pressable(tree, label(name))).toBeDefined();
    expect(pressable(tree, label(CATEGORY_ICON_CHOICES[24]))).toBeUndefined();
    act(() => pressable(tree, 'Browse all icons').props.onPress());
    for (const name of CATEGORY_ICON_CHOICES) expect(pressable(tree, label(name))).toBeDefined();
    // The emoji field of an earlier build is gone.
    expect(pressable(tree, 'Use your own emoji')).toBeUndefined();
    expect(field(tree, 'Your emoji')).toBeUndefined();
  });

  it('browses all icons and keeps a chosen extra icon visible when collapsed', async () => {
    const { tree } = await render();
    const iconName = CATEGORY_ICON_CHOICES[CATEGORY_ICON_CHOICES.length - 1];
    const iconLabel = `${iconName.replace(/-/g, ' ')} icon`;
    expect(pressable(tree, iconLabel)).toBeUndefined();
    act(() => pressable(tree, 'Browse all icons').props.onPress());
    act(() => pressable(tree, iconLabel).props.onPress());
    act(() => pressable(tree, 'Show less, icons').props.onPress());
    expect(pressable(tree, iconLabel).props.accessibilityState).toEqual({ selected: true });
    await type(tree, 'My category');
    await save(tree);
    expect(mockCreate.mock.calls[0][0]).toEqual(expect.objectContaining({ icon: iconName }));
  });

  it('picks a built-in icon', async () => {
    const { tree } = await render();
    act(() => pressable(tree, 'airplane icon').props.onPress());
    expect(preview(tree)).toBe('airplane');
    await type(tree, 'Trips');
    await save(tree);
    expect(mockCreate.mock.calls[0][0]).toEqual(expect.objectContaining({ icon: 'airplane' }));
  });
});

describe('AddCategoryModal — editing', () => {
  it('reports saved changes and warns if queued private reminders cannot be refreshed', async () => {
    mockUpdate.mockResolvedValueOnce(false);
    const { tree, onSaved } = await render(cat({ id: 'private', name: 'Private' }));
    await save(tree);
    expect(onSaved).toHaveBeenCalledTimes(1);
    expect(showAlert).toHaveBeenCalledWith(
      'Reminders need attention',
      expect.stringContaining('may still show private details')
    );
  });
  it('opens on the category, with its type fixed', async () => {
    const own = cat({ id: 'fuel', name: 'Test Fuel', isSensitive: true });
    const { tree } = await render(own);
    expect(byId(tree, 'name').props.value).toBe('Test Fuel');
    expect(byId(tree, 'sensitive').props.value).toBe(true);
    expect(() => byId(tree, 'kind')).toThrow();
    expect(texts(tree).some((t) => t.includes('The type can’t be changed'))).toBe(true);
  });

  it('updates in place — never creates — and cannot send a type', async () => {
    const own = cat({ id: 'fuel', name: 'Test Fuel' });
    const { tree, onSaved } = await render(own);
    act(() => pressable(tree, 'Parent category (optional)').props.onPress());
    await type(tree, 'Test Petrol');
    act(() => pressable(tree, 'Inside Test Food').props.onPress());
    await save(tree);
    expect(mockUpdate).toHaveBeenCalledWith('fuel', {
      name: 'Test Petrol',
      icon: own.icon,
      color: own.color,
      parentId: 'food',
      isSensitive: false,
    });
    expect(mockCreate).not.toHaveBeenCalled();
    expect(onSaved).toHaveBeenCalledTimes(1);
  });

  it('lets a subcategory move back to the top level', async () => {
    const { tree } = await render(eatOut);
    act(() => pressable(tree, 'Move to another category').props.onPress());
    expect(parentChoices(tree)).toEqual(['Top level, no parent category', 'Inside Test Food']);
    act(() => pressable(tree, 'Top level, no parent category').props.onPress());
    await save(tree);
    expect(mockUpdate).toHaveBeenCalledWith('eatout', expect.objectContaining({ parentId: null }));
  });

  it('gives no parent picker to a category that has subcategories of its own', async () => {
    const { tree } = await render(food);
    expect(hasParentPicker(tree)).toBe(false);
    // The same category with nothing under it gets one.
    expect(hasParentPicker((await render(food, { allCategories: [food, salary] })).tree)).toBe(true);
  });

  it('counts archived subcategories too, and never offers an archived category as a parent', async () => {
    const travel = cat({ id: 'travel', name: 'Test Travel' });
    const oldTrips = cat({ id: 'trips', name: 'Test Trips', parentId: 'travel', archived: true });
    const oldTop = cat({ id: 'oldtop', name: 'Test Old', archived: true });
    const allCategories = [...all, travel, oldTrips, oldTop];
    // Saving one with an archived subcategory under another would only fail.
    expect(hasParentPicker((await render(travel, { allCategories })).tree)).toBe(false);
    const { tree } = await render(eatOut, { allCategories });
    act(() => pressable(tree, 'Move to another category').props.onPress());
    expect(parentChoices(tree)).toEqual([
      'Top level, no parent category',
      'Inside Test Food',
      'Inside Test Travel',
    ]);
  });

  it('locks the name of a built-in category and hides Archive or delete for it', async () => {
    const builtIn = cat({ id: 'loans', name: 'Test Loans', isSystem: true });
    const { tree } = await render(builtIn, { onManage: jest.fn() });
    expect(byId(tree, 'name').props.editable).toBe(false);
    expect(hasParentPicker(tree)).toBe(false);
    expect(tree.root.findAllByType(SheetLink)).toHaveLength(0);
    expect(texts(tree).some((t) => t.startsWith('Built-in category'))).toBe(true);
  });

  it('offers Archive or delete for your own category, and opens it', async () => {
    const onManage = jest.fn();
    const own = cat({ id: 'fuel', name: 'Test Fuel' });
    const { tree } = await render(own, { onManage });
    act(() => tree.root.findByType(SheetLink).props.onPress());
    expect(onManage).toHaveBeenCalledTimes(1);
  });

  it('does not offer Archive or delete when adding a new category', async () => {
    const { tree } = await render(null, { onManage: jest.fn() });
    expect(tree.root.findAllByType(SheetLink)).toHaveLength(0);
  });
});

describe('AddCategoryModal — editing the icon', () => {
  it('shows the icon of a category that is further down the list in the last of the first tiles, and lets it be switched', async () => {
    const further = CATEGORY_ICON_CHOICES[40];
    const { tree } = await render(cat({ id: 'x', name: 'Further', icon: further }));
    expect(preview(tree)).toBe(further);
    expect(pressable(tree, `${further.replace(/-/g, ' ')} icon`).props.accessibilityState).toEqual({
      selected: true,
    });
    act(() => pressable(tree, 'car icon').props.onPress());
    expect(preview(tree)).toBe('car');
    await save(tree);
    expect(mockUpdate.mock.calls[0][1]).toEqual(expect.objectContaining({ icon: 'car' }));
  });

  it('keeps an emoji a category already has (from an earlier build) and saves it unchanged, with no field for it', async () => {
    const { tree } = await render(cat({ id: 'coffee', name: 'Coffee runs', icon: COFFEE }));
    expect(preview(tree)).toBe(COFFEE);
    expect(field(tree, 'Your emoji')).toBeUndefined();
    await save(tree);
    expect(mockUpdate.mock.calls[0][1]).toEqual(expect.objectContaining({ icon: COFFEE }));
  });

  it('draws a damaged icon as the tag, and saves it as the tag', async () => {
    const { tree } = await render(cat({ id: 'bad', name: 'Odd', icon: 'NOT AN ICON' }));
    expect(preview(tree)).toBe('tag');
    await save(tree);
    expect(mockUpdate.mock.calls[0][1]).toEqual(expect.objectContaining({ icon: 'tag' }));
  });
});
