/** The white tiles screens hold their rows in. */
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { StyleSheet, Text } from 'react-native';
import { theme } from '@/constants/theme';
import { SCREEN } from './screenStyles';
import { ListCard } from './SummaryCard';

const texts = (tree: ReactTestRenderer) =>
  tree.root.findAllByType(Text).map((t) => [t.props.children].flat().join(''));

function render(ui: React.ReactElement) {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(ui);
  });
  return tree;
}

describe('SummaryCard pieces', () => {
  it('holds list rows on a white tile at the screen gutter', () => {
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
