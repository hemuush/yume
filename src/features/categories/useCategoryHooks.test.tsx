/** What the Categories page's two hooks hand it: lists that keep their identity, and what archiving says it hides. */
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import type { Category } from '@/types';

jest.mock('@/hooks/useScreenLoad', () => ({
  useScreenLoad: (load: () => Promise<void>) => ({
    loaded: true,
    hasData: true,
    loadError: null,
    reload: load,
  }),
}));
jest.mock('@/components/AppDialog', () => ({ showAlert: jest.fn() }));
jest.mock('@/components/UndoToast', () => ({ useUndoToast: () => ({ show: jest.fn() }) }));
jest.mock('@/lib/privacyReminderFeedback', () => ({ showPrivacyReminderWarning: jest.fn() }));
const mockCounts = jest.fn();
jest.mock('@/db/ledger', () => ({
  listCategories: async () => [],
  getCategoryUseCounts: async () => mockCounts(),
}));

import { showAlert } from '@/components/AppDialog';
import { createCategoriesSheets } from './categoriesSheetsStore';
import { useCategoriesData } from './useCategoriesData';
import { useCategoryActions } from './useCategoryActions';

function renderHook<T>(use: () => T) {
  const held: { current: T | null } = { current: null };
  function Probe() {
    const value = use();
    require('react').useEffect(() => {
      held.current = value;
    });
    return null;
  }
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<Probe />);
  });
  return { value: () => held.current!, unmount: () => act(() => tree.unmount()) };
}

it('keeps the same use counts through a reload that counted the same entries', async () => {
  mockCounts.mockImplementation(() => new Map([['Food', 3]]));
  const hook = renderHook(useCategoriesData);
  await act(() => hook.value().reload());
  const first = hook.value().useCounts;
  expect(first.get('Food')).toBe(3);
  await act(() => hook.value().reload());
  expect(hook.value().useCounts).toBe(first);
  mockCounts.mockImplementation(() => new Map([['Food', 4]]));
  await act(() => hook.value().reload());
  expect(hook.value().useCounts.get('Food')).toBe(4);
  hook.unmount();
});

it('counts only the subcategories that archiving hides, not one archived already', () => {
  const category = (id: string, extra: Partial<Category> = {}) =>
    ({
      id,
      name: id,
      kind: 'expense',
      parentId: null,
      archived: false,
      isSystem: false,
      ...extra,
    }) as Category;
  const food = category('Food');
  const allCategories = [
    food,
    category('Coffee', { parentId: 'Food' }),
    category('Old', { parentId: 'Food', archived: true }),
  ];
  const sheets = createCategoriesSheets();
  const hook = renderHook(() => useCategoryActions({ sheets, allCategories, reload: async () => undefined }));
  act(() => hook.value().onArchive(food));
  expect(showAlert).toHaveBeenCalledWith(
    'Archive “Food”?',
    expect.stringMatching(/^Hides it and its 1 subcategory from pickers\./),
    expect.any(Array)
  );
  hook.unmount();
});
