/** A few small figures side by side: the one row Goals, Loans, Friends, Reports and the sheets all use. */
import { StyleSheet, View } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { FigureFacts, type FigureFact } from './FigureFacts';

const mounted: ReactTestRenderer[] = [];
afterEach(() => {
  act(() => mounted.splice(0).forEach((tree) => tree.unmount()));
  jest.restoreAllMocks();
});

function render(
  facts: FigureFact[],
  phone: { width: number; fontScale: number } = { width: 390, fontScale: 1 }
) {
  jest
    .spyOn(require('react-native'), 'useWindowDimensions')
    .mockReturnValue({ ...phone, height: 800, scale: 3 });
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<FigureFacts facts={facts} />);
  });
  mounted.push(tree);
  return tree;
}
const styleOf = (node: ReactTestInstance) => StyleSheet.flatten(node.props.style) ?? {};
const word = (tree: ReactTestRenderer, text: string) =>
  tree.root.findAllByType(Text).find((t) => t.props.children === text)!;
const row = (tree: ReactTestRenderer) => tree.root.findAllByType(View)[0];
/** The box that holds a fact's name and figure. */
const fact = (tree: ReactTestRenderer, label: string) =>
  tree.root
    .findAllByType(View)
    .filter((n) => n !== row(tree) && n.findAllByType(Text).some((t) => t.props.children === label))[0];

const LOAN: FigureFact[] = [
  { label: 'Next EMI', value: '₹11,177', sub: 'Sat, 5 Dec · overdue', subTone: 'late' },
  { label: 'Borrowed', value: '₹4,50,000', sub: 'Since 5 Jun 2025' },
  { label: 'Interest to pay', value: '₹35,673' },
];

it('reads each name with its figure, and the line under it', () => {
  const words = render(LOAN)
    .root.findAllByType(Text)
    .map((t) => t.props.children);
  expect(words).toEqual([
    'Next EMI',
    '₹11,177',
    'Sat, 5 Dec · overdue',
    'Borrowed',
    '₹4,50,000',
    'Since 5 Jun 2025',
    'Interest to pay',
    '₹35,673',
  ]);
});

it('stands the figures on one baseline: from the top where there are lines under them, else from the bottom', () => {
  expect(styleOf(row(render(LOAN))).alignItems).toBe('flex-start');
  // A name that takes two lines pushes only itself up.
  expect(styleOf(row(render([{ label: 'A month · 2 goals', value: '₹3,500' }]))).alignItems).toBe('flex-end');
});

it('colours a figure or the line under it only where that says something', () => {
  const tree = render([
    { label: 'Owed to you', value: '₹1,200', color: theme.colors.incomeText, sub: 'from 1 person' },
    { label: 'Income', value: '₹85,000', sub: '↑ 4% vs the month before', subTone: 'good', wide: true },
    LOAN[0],
  ]);
  expect(styleOf(word(tree, '₹1,200')).color).toBe(theme.colors.incomeText);
  expect(styleOf(word(tree, '₹85,000')).color).toBe(theme.colors.textPrimary);
  expect(styleOf(word(tree, 'from 1 person')).color).toBe(theme.colors.textSecondary);
  expect(styleOf(word(tree, '↑ 4% vs the month before')).color).toBe(theme.colors.incomeText);
  expect(styleOf(word(tree, 'Sat, 5 Dec · overdue')).color).toBe(theme.colors.expenseText);
  expect(styleOf(fact(tree, 'Income')).flex).toBeGreaterThan(
    styleOf(fact(tree, 'Owed to you')).flex as number
  );
});

it.each([
  { width: 320, fontScale: 1 },
  { width: 390, fontScale: 1.3 },
])(
  'gives each fact a line of its own at $width / $fontScale, as tall as it needs and never cut short',
  (phone) => {
    const tree = render(LOAN, phone);
    expect(styleOf(row(tree)).flexDirection).toBe('column');
    expect(styleOf(fact(tree, 'Borrowed'))).toMatchObject({ flex: 0, flexDirection: 'row' });
    expect(word(tree, '₹4,50,000').props.numberOfLines).toBeUndefined();
  }
);
