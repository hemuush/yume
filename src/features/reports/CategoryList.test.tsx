/** The breakdown sheet a category or account row opens, and the category page's own split. Figures are made up. */
import { Text } from 'react-native';
import { act, create, ReactTestRenderer } from 'react-test-renderer';

jest.mock('@expo/vector-icons/Feather', () => () => null);
jest.mock('@/components/MaterialCommunityIcons', () => () => null);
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
    changes={new Map()}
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

it('heads an account’s breakdown once, with the account’s icon on its row', () => {
  const r = render(list({ splitCaption: 'Top categories' }));
  expect(texts(r).filter((t) => t === 'Top categories')).toHaveLength(1);
  expect(texts(r)).not.toContain('By subcategory');
  const icons = r.root.findAllByType(CategoryIcon).map((n) => n.props.name);
  expect(icons).toEqual(['wallet-outline']);
  act(() => r.unmount());
});

it('reads out a row’s amount, share and change, which its label replaces', () => {
  const r = render(
    list({
      breakdown: [item('Shopping', 995_000, true), item('Tea', 5_000)],
      spentMinor: 1_000_000,
      changes: new Map([
        ['Shopping', { diffMinor: 192_600, isNew: false }],
        ['Tea', { diffMinor: 0, isNew: false }],
      ]),
      selectedId: null,
      split: null,
    })
  );
  const value = (name: string) =>
    r.root.find((n) => n.props.accessibilityLabel === `${name}. Open breakdown` && n.props.onPress).props
      .accessibilityValue.text;
  expect(value('Shopping')).toBe('₹9,950, 100%, ₹1,926 more');
  // No change is neither marked on screen nor spoken.
  expect(value('Tea')).toBe('₹50, <1%');
  act(() => r.unmount());
});

it('never calls a small part of a category 0%', () => {
  const small = [item('Clothes', 999_000), item('Buttons', 1_000)];
  const sheet = render(list({ breakdown: [item('Shopping', 1_000_000, true)], split: small }));
  expect(texts(sheet)).toContain('<1%');
  act(() => sheet.unmount());
  const page = render(
    <SplitBreakdown
      color="#F0876A"
      totalMinor={1_000_000}
      items={small.map((row) => ({ key: row.name, name: row.name, minor: row.totalMinor }))}
    />
  );
  expect(texts(page)).toContain('<1%');
  act(() => page.unmount());
});

it('draws a group with no colour of its own in visible steps of the category’s, even for a short hex', () => {
  const page = render(
    <SplitBreakdown
      color="#fd4"
      totalMinor={10_000}
      items={[
        { key: 'a', name: 'Clothes', minor: 9_000, color: '#245797' },
        { key: 'rest', name: 'Buttons', minor: 1_000 },
      ]}
    />
  );
  const fills = page.root
    .findAll((n) => typeof n.type === 'string')
    .map((n) => [n.props.style].flat(Infinity).reduce((c, x) => x?.backgroundColor ?? c, undefined))
    .filter(Boolean);
  expect(fills).toContain('#245797');
  const steps = fills.filter((c) => String(c).startsWith('rgba('));
  // Its dot: the rule under the row is ink.
  expect(steps).toHaveLength(1);
  expect(steps[0]).toMatch(/^rgba\(\d+, \d+, \d+, 0\.7\)$/);
  // Darkened like every other mark on the pale page, not the pale yellow itself.
  expect(steps[0]).not.toContain('255, 221, 68');
  act(() => page.unmount());
});

it('gives each row its share of the whole', () => {
  const size = jest
    .spyOn(require('react-native'), 'useWindowDimensions')
    .mockReturnValue({ width: 390, height: 800, scale: 2, fontScale: 1 });
  const r = render(
    list({
      breakdown: [item('Shopping', 543_000), item('Tea', 457_000)],
      spentMinor: 1_000_000,
      selectedId: null,
      split: null,
    })
  );
  expect(texts(r).filter((t) => t === '54%' || t === '46%')).toEqual(['54%', '46%']);
  act(() => r.unmount());
  size.mockRestore();
});
