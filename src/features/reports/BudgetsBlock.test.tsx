/** Reports' budgets: what is left or over, and where today falls. Made-up figures. */
import { create, act, ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';
import { BudgetsBlock } from './BudgetsBlock';

const row = (id: string, spentMinor: number, limitMinor: number) => ({
  id,
  name: id,
  icon: 'tag',
  color: '#8FE8C8',
  spentMinor,
  limitMinor,
});

function render(todayShare?: number) {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <BudgetsBlock
        budget={{ spentMinor: 1_250_000, limitMinor: 1_400_000 } as never}
        rows={[row('Food', 740_000, 600_000), row('Travel', 510_000, 800_000)]}
        todayShare={todayShare}
      />
    );
  });
  return tree;
}
const texts = (t: ReactTestRenderer) =>
  t.root.findAllByType(Text).map((n) => [n.props.children].flat(Infinity).join(''));

it('says what is over or left, and marks today on a running month', () => {
  const tree = render(22 / 31);
  expect(texts(tree)).toEqual(expect.arrayContaining(['₹1,400 over', '₹2,900 left', 'Line marks today']));
  expect(
    tree.root.findAll((n) => n.props.testID === 'today-mark' && typeof n.type === 'string')
  ).toHaveLength(2);
});

it('has no today mark for other periods', () => {
  const tree = render();
  expect(tree.root.findAll((n) => n.props.testID === 'today-mark')).toHaveLength(0);
  expect(texts(tree)).toContain('₹12,500 of ₹14,000');
});
