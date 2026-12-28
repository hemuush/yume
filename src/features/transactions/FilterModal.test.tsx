jest.mock('@/db/expenseLabels', () => ({ listExpenseLabels: jest.fn().mockResolvedValue([]) }));
/** Activity's filter sheet: what it opens on, how the type narrows categories, and what Apply / Clear hand back. */
import { create, act, ReactTestRenderer } from 'react-test-renderer';

jest.setTimeout(120000);

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/components/ModalSheet', () => ({
  ModalSheet: ({ children, footer }: { children: unknown; footer?: unknown }) =>
    require('react').createElement(require('react').Fragment, null, children, footer),
}));
jest.mock('@/components/SheetTabs', () => ({
  SheetTabs: (p: { value: string }) =>
    require('react').createElement(require('react-native').View, { testID: 'type', ...p }),
}));

import { FilterModal } from './FilterModal';
import type { ActivityFilter } from './activityFilter';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Chip } from '@/components/Chip';
import { TextInput } from '@/components/Text';
import { listExpenseLabels } from '@/db/expenseLabels';
import type { Account, Category } from '@/types';

const cat = (id: string, name: string, kind: Category['kind'], parentId: string | null = null) =>
  ({
    id,
    name,
    kind,
    parentId,
    icon: 'tag',
    color: '#999999',
    archived: false,
    sortOrder: 0,
    isSensitive: false,
    isSystem: false,
  }) as Category;
const categories = [
  cat('food', 'Test Food', 'expense'),
  cat('eatout', 'Test Eating out', 'expense', 'food'),
  cat('fuel', 'Test Fuel', 'expense'),
  cat('pay', 'Test Pay', 'income'),
];
const acc = (id: string, name: string) => ({ id, name, type: 'bank', currency: 'INR' }) as Account;
const accounts = [acc('a1', 'Test Bank'), acc('a2', 'Test Cash')];

const none: ActivityFilter = { type: 'all', categoryIds: [], accountIds: [] };
const mounted: ReactTestRenderer[] = [];
const labels = (t: ReactTestRenderer) => t.root.findAllByType(Chip).map((c) => c.props.label);
const chip = (t: ReactTestRenderer, label: string) =>
  t.root.findAllByType(Chip).find((c) => c.props.label === label)!;
const typeControl = (t: ReactTestRenderer) => t.root.findByProps({ testID: 'type' });
const button = (t: ReactTestRenderer, title: string) =>
  t.root.findAllByType(PrimaryButton).find((b) => b.props.title === title)!;

function element(visible: boolean, filter: ActivityFilter, onApply = jest.fn(), accs = accounts) {
  return (
    <FilterModal
      visible={visible}
      categories={categories}
      accounts={accs}
      filter={filter}
      onClose={jest.fn()}
      onApply={onApply}
    />
  );
}
async function render(filter: ActivityFilter = none, accs = accounts) {
  const onApply = jest.fn();
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(element(true, filter, onApply, accs));
  });
  mounted.push(tree);
  return { tree, onApply };
}

afterEach(() => act(() => mounted.splice(0).forEach((t) => t.unmount())));

describe('FilterModal', () => {
  it('filters recent labels locally without reloading on each keystroke', async () => {
    (listExpenseLabels as jest.Mock).mockClear().mockResolvedValueOnce(['Lunch', 'Travel']);
    let tree!: ReactTestRenderer;
    await act(async () => {
      tree = create(element(true, none));
    });
    mounted.push(tree);
    act(() => tree.root.findByType(TextInput).props.onChangeText(' lun '));
    expect(labels(tree)).toContain('Lunch');
    expect(labels(tree)).not.toContain('Travel');
    expect(listExpenseLabels).toHaveBeenCalledTimes(1);
  });
  it('keeps the labels when stepping between All and Spent, instead of reading them again', async () => {
    (listExpenseLabels as jest.Mock).mockClear().mockResolvedValueOnce(['Lunch']);
    const { tree } = await render();
    await act(async () => typeControl(tree).props.onChange('expense'));
    expect(labels(tree)).toContain('Lunch');
    expect(listExpenseLabels).toHaveBeenCalledTimes(1);
  });
  it('opens on the filter already applied', async () => {
    const { tree } = await render({ type: 'expense', categoryIds: ['fuel'], accountIds: ['a2'] });
    expect(typeControl(tree).props.value).toBe('expense');
    expect(chip(tree, 'Test Fuel').props.active).toBe(true);
    expect(chip(tree, 'Test Food').props.active).toBe(false);
    expect(chip(tree, 'Test Cash').props.active).toBe(true);
    expect(chip(tree, 'Test Bank').props.active).toBe(false);
  });

  it('shows only top-level categories until one with subcategories is tapped', async () => {
    const { tree } = await render();
    expect(labels(tree)).toEqual(
      expect.arrayContaining(['Test Food', 'Test Fuel', 'Test Pay', 'Test Bank', 'Test Cash'])
    );
    expect(labels(tree)).not.toContain('Test Eating out');

    act(() => chip(tree, 'Test Food').props.onPress());
    expect(chip(tree, 'Test Food').props.active).toBe(false);
    expect(labels(tree)).toContain('Test Eating out');

    act(() => chip(tree, 'Test Fuel').props.onPress());
    expect(labels(tree)).not.toContain('Test Eating out');
  });

  it('narrows a selected category family to a child without keeping the broader filter', async () => {
    const { tree, onApply } = await render();
    act(() => chip(tree, 'Test Food').props.onPress());
    act(() => chip(tree, 'All Test Food').props.onPress());
    expect(chip(tree, 'All Test Food').props.active).toBe(true);
    act(() => chip(tree, 'Test Eating out').props.onPress());
    expect(chip(tree, 'All Test Food').props.active).toBe(false);
    act(() => button(tree, 'Apply').props.onPress());
    expect(onApply).toHaveBeenCalledWith({ ...none, categoryIds: ['eatout'] });
  });

  it('lets a category be switched off again by tapping it twice', async () => {
    const { tree } = await render();
    act(() => chip(tree, 'Test Fuel').props.onPress());
    act(() => chip(tree, 'Test Fuel').props.onPress());
    expect(chip(tree, 'Test Fuel').props.active).toBe(false);
  });

  it('narrows the categories to the chosen type and drops picks of the other kind', async () => {
    const { tree, onApply } = await render({ type: 'all', categoryIds: ['fuel', 'pay'], accountIds: [] });
    act(() => typeControl(tree).props.onChange('income'));
    expect(labels(tree)).toContain('Test Pay');
    expect(labels(tree)).not.toContain('Test Fuel');
    act(() => button(tree, 'Apply').props.onPress());
    expect(onApply).toHaveBeenCalledWith({ type: 'income', categoryIds: ['pay'], accountIds: [] });
  });

  it('keeps every pick while the type stays on All', async () => {
    const { tree, onApply } = await render({ type: 'all', categoryIds: ['fuel', 'pay'], accountIds: [] });
    act(() => button(tree, 'Apply').props.onPress());
    expect(onApply).toHaveBeenCalledWith({ type: 'all', categoryIds: ['fuel', 'pay'], accountIds: [] });
  });

  it('hides the category chips for transfers, which have no categories of their own', async () => {
    const { tree } = await render();
    act(() => typeControl(tree).props.onChange('transfer'));
    expect(labels(tree)).not.toContain('Test Fuel');
    expect(labels(tree)).toContain('Test Bank');
  });

  it('offers the account filter only when there is more than one account', async () => {
    const { tree } = await render(none, [acc('a1', 'Test Bank')]);
    expect(labels(tree)).not.toContain('Test Bank');
  });

  it('applies the chosen accounts and categories together', async () => {
    const { tree, onApply } = await render();
    act(() => chip(tree, 'Test Bank').props.onPress());
    act(() => chip(tree, 'Test Cash').props.onPress());
    act(() => chip(tree, 'Test Cash').props.onPress());
    act(() => chip(tree, 'Test Fuel').props.onPress());
    act(() => button(tree, 'Apply').props.onPress());
    expect(onApply).toHaveBeenCalledWith({ type: 'all', categoryIds: ['fuel'], accountIds: ['a1'] });
  });

  it('clears every filter in one tap, whatever is picked in the sheet', async () => {
    const { tree, onApply } = await render({ type: 'expense', categoryIds: ['fuel'], accountIds: ['a1'] });
    act(() => button(tree, 'Clear filters').props.onPress());
    expect(onApply).toHaveBeenCalledWith(none);
  });

  it('forgets unapplied picks when it is reopened', async () => {
    const { tree } = await render();
    act(() => chip(tree, 'Test Fuel').props.onPress());
    act(() => typeControl(tree).props.onChange('expense'));
    act(() => tree.update(element(false, none)));
    await act(async () => tree.update(element(true, none)));
    expect(typeControl(tree).props.value).toBe('all');
    expect(chip(tree, 'Test Fuel').props.active).toBe(false);
  });
});

describe('FilterModal count', () => {
  it('says how many entries the picks would show', async () => {
    let tree!: ReactTestRenderer;
    const countFor = (f: ActivityFilter) => (f.categoryIds.length ? 3 : 12);
    await act(async () => {
      tree = create(
        <FilterModal
          visible
          categories={categories}
          accounts={accounts}
          filter={none}
          onClose={jest.fn()}
          onApply={jest.fn()}
          countFor={countFor}
        />
      );
    });
    mounted.push(tree);
    expect(button(tree, 'Show 12 entries')).toBeDefined();
    act(() => chip(tree, 'Test Fuel').props.onPress());
    expect(button(tree, 'Show 3 entries')).toBeDefined();
  });
});

it('drops hidden category picks when switching to transfers, preserving the account filter', async () => {
  const { tree, onApply } = await render({ type: 'expense', categoryIds: ['food'], accountIds: ['a2'] });
  act(() => typeControl(tree).props.onChange('transfer'));
  act(() => button(tree, 'Apply').props.onPress());
  expect(onApply).toHaveBeenCalledWith({ type: 'transfer', categoryIds: [], accountIds: ['a2'] });
});

it('keeps a selected expense label and clears it for an incompatible type', async () => {
  const { tree, onApply } = await render({
    type: 'expense',
    categoryIds: [],
    accountIds: [],
    expenseLabel: 'Lunch',
  });
  act(() => button(tree, 'Apply').props.onPress());
  expect(onApply).toHaveBeenLastCalledWith({
    type: 'expense',
    categoryIds: [],
    accountIds: [],
    expenseLabel: 'Lunch',
  });
  act(() => typeControl(tree).props.onChange('income'));
  act(() => button(tree, 'Apply').props.onPress());
  expect(onApply).toHaveBeenLastCalledWith({ type: 'income', categoryIds: [], accountIds: [] });
});

describe('the label box', () => {
  const labelBox = (t: ReactTestRenderer) =>
    t.root.findAllByType(TextInput).find((i) => i.props.accessibilityLabel === 'Filter expense label')!;
  const texts = (t: ReactTestRenderer) =>
    t.root.findAll((n) => typeof n.props.children === 'string').map((n) => n.props.children as string);

  it('keeps what is typed as it was typed: no added capital, no autocorrect (a label matches exactly)', async () => {
    const { tree } = await render();
    expect(labelBox(tree).props.autoCapitalize).toBe('none');
    expect(labelBox(tree).props.autoCorrect).toBe(false);
  });

  it('says to tap a label when a half-typed word narrows the list, and not once it is one of them', async () => {
    (listExpenseLabels as jest.Mock).mockResolvedValue(['Lunch', 'Lunch at work', 'Fuel']);
    const { tree } = await render();
    expect(texts(tree)).not.toContain('Tap a label below to filter by it.');
    act(() => labelBox(tree).props.onChangeText('lun'));
    expect(texts(tree)).toContain('Tap a label below to filter by it.');
    act(() => labelBox(tree).props.onChangeText('Lunch'));
    expect(texts(tree)).not.toContain('Tap a label below to filter by it.');
    // Nothing matches: no hint to tap something that is not there.
    act(() => labelBox(tree).props.onChangeText('zzz'));
    expect(texts(tree)).not.toContain('Tap a label below to filter by it.');
    (listExpenseLabels as jest.Mock).mockResolvedValue([]);
  });
});
