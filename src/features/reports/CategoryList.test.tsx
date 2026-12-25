/** The breakdown sheet a category or account row opens, and the category page's own split. Figures are made up. */
import { Text } from 'react-native';
import { act, create, ReactTestRenderer } from 'react-test-renderer';

jest.mock('@expo/vector-icons/Feather', () => () => null);
jest.mock('@expo/vector-icons/MaterialCommunityIcons', () => () => null);
jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/components/ModalSheet', () => ({
  ModalSheet: ({ visible, children }: { visible: boolean; children: React.ReactNode }) =>
    visible ? children : null,
}));
jest.mock('@/theme/PrivacyContext', () => ({ usePrivacy: () => ({ hideAmounts: false }) }));

import { CategoryIcon } from '@/components/CategoryIcon';
import { CategoryList } from './CategoryList';
import { SplitBreakdown } from './SplitBreakdown';
import type { CategoryBreakdownItem } from '@/db/reports';

const item = (id: string, totalMinor: number, hasSubcategories = false): CategoryBreakdownItem => ({
  categoryId: id,
  name: id,
  color: '#F0876A',
  totalMinor,
  hasSubcategories,
  isSensitive: false,
});
const render = (el: React.ReactElement) => {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(el);
  });
  return r;
};
const texts = (r: ReactTestRenderer) =>
  r.root.findAllByType(Text).map((t) => [t.props.children].flat(Infinity).join(''));
const list = (over: Partial<React.ComponentProps<typeof CategoryList>> = {}) => (
  <CategoryList
    breakdown={[item('Shopping', 10_000, true)]}
    spentMinor={10_000}
    deltas={new Map()}
    expanded={false}
    onToggleExpanded={jest.fn()}
    selectedId="Shopping"
    onSelect={jest.fn()}
    split={[item('Clothes', 15_000), item('Gadgets', 5_000)]}
    {...over}
  />
);

it('shares a category out over its own rows when a refund leaves it below them', () => {
  const r = render(list());
  expect(texts(r)).toEqual(expect.arrayContaining(['75%', '25%']));
  expect(texts(r)).not.toContain('150%');
  act(() => r.unmount());
});

it('does the same on the category page', () => {
  const r = render(
    <SplitBreakdown
      color="#F0876A"
      totalMinor={10_000}
      items={[
        { key: 'a', name: 'Clothes', minor: 15_000 },
        { key: 'b', name: 'Gadgets', minor: 5_000 },
      ]}
    />
  );
  expect(texts(r)).toEqual(expect.arrayContaining(['75%', '25%']));
  act(() => r.unmount());
});

it('heads an account’s breakdown once, with the account’s icon', () => {
  const r = render(list({ splitCaption: 'Top categories' }));
  expect(texts(r).filter((t) => t === 'Top categories')).toHaveLength(1);
  expect(texts(r)).not.toContain('By subcategory');
  const icons = r.root.findAllByType(CategoryIcon).map((n) => n.props.name);
  expect(icons).toEqual(['wallet-outline', 'wallet-outline']);
  act(() => r.unmount());
});
