/**
 * The summary card shared by Budgets, Recurring, Investments and Friends & family: its figure,
 * facts and list card. Made-up figures.
 */
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { StyleSheet, Text } from 'react-native';
import { theme } from '@/constants/theme';
import { SCREEN } from './screenStyles';
import { ListCard, SummaryFacts, summaryFigureBig } from './SummaryCard';

const texts = (tree: ReactTestRenderer) =>
  tree.root.findAllByType(Text).map((t) => [t.props.children].flat().join(''));
const colorOf = (tree: ReactTestRenderer, text: string) => {
  const node = tree.root.findAllByType(Text).find((t) => [t.props.children].flat().join('') === text)!;
  return (StyleSheet.flatten(node.props.style) as { color?: string }).color;
};

function render(ui: React.ReactElement) {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(ui);
  });
  return tree;
}

describe('SummaryCard pieces', () => {
  it('uses the authored figure size before applying the system text scale', () => {
    expect(summaryFigureBig.fontSize).toBe(28);
  });

  it('colours a fact by tone, and leaves the rest neutral', () => {
    const tree = render(
      <>
        <SummaryFacts
          facts={[
            { label: 'Spent', value: '₹24,180' },
            { label: 'Gain', value: '+₹92,300', tone: 'good' },
            { label: 'Needs a look', value: '1 over', tone: 'bad' },
            { label: 'Pace', value: '1 ahead', tone: 'warn' },
          ]}
        />
      </>
    );
    expect(colorOf(tree, '₹24,180')).toBe(theme.colors.textPrimary);
    expect(colorOf(tree, '+₹92,300')).toBe(theme.colors.incomeText);
    expect(colorOf(tree, '1 over')).toBe(theme.colors.expenseText);
    expect(colorOf(tree, '1 ahead')).toBe(theme.colors.warnInk);
  });

  it('draws nothing for no facts', () => {
    expect(render(<SummaryFacts facts={[]} />).toJSON()).toBeNull();
  });

  it('holds list rows in a card on the screen gutter', () => {
    const tree = render(
      <ListCard>
        <Text>Row</Text>
      </ListCard>
    );
    expect(texts(tree)).toEqual(['Row']);
    const card = tree.root.findByType(ListCard).findAll((n) => typeof n.type === 'string')[0];
    expect(StyleSheet.flatten(card.props.style)).toMatchObject({
      marginHorizontal: SCREEN.gutter,
      backgroundColor: theme.colors.surface,
    });
  });
});
