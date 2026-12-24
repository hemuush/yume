/** The net card on Friends & family: the net figure, the two sides and who they cover. Made-up figures. */
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';
import { PeopleNet } from './PeopleNet';

const texts = (tree: ReactTestRenderer) =>
  tree.root.findAllByType(Text).map((t) => [t.props.children].flat().join(''));

function render(props: Partial<React.ComponentProps<typeof PeopleNet>> = {}) {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <PeopleNet
        netMinor={435_000}
        owedToYouMinor={935_000}
        youOweMinor={500_000}
        owedCount={3}
        oweCount={1}
        {...props}
      />
    );
  });
  return tree;
}

describe('PeopleNet', () => {
  it('says what the balances come to and counts the people on each side', () => {
    const shown = texts(render());
    expect(shown).toEqual(
      expect.arrayContaining(['Overall, you get back', '₹4,350', 'from 3 people', 'to 1 person'])
    );
  });

  it('shows what is owed to you and what you owe', () => {
    const shown = texts(render());
    expect(shown).toEqual(expect.arrayContaining(['Owed to you', '₹9,350', 'You owe', '₹5,000']));
  });

  it('says so when you owe more, with a single person in the singular', () => {
    const shown = texts(
      render({ netMinor: -500_000, owedToYouMinor: 0, youOweMinor: 500_000, owedCount: 0, oweCount: 1 })
    );
    expect(shown).toEqual(expect.arrayContaining(['Overall, you owe', '₹5,000', 'to 1 person']));
  });
});
