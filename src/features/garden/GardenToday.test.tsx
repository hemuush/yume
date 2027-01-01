/** Today under the plants: what is left of the daily goal, its bar, and the way to change the goal. */
import { StyleSheet, Text } from 'react-native';
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { GrowFill } from '@/components/GrowFill';
import { theme } from '@/constants/theme';
import { GardenToday } from './GardenToday';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());

const mounted: ReactTestRenderer[] = [];
afterEach(() => act(() => mounted.splice(0).forEach((tree) => tree.unmount())));

function render(over: Partial<React.ComponentProps<typeof GardenToday>> = {}) {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <GardenToday goalMinor={80000} spentMinor={48000} showBar onEditGoal={jest.fn()} {...over} />
    );
  });
  mounted.push(tree);
  const words = tree.root.findAllByType(Text).map((t) => [t.props.children].flat(Infinity).join(''));
  const spoken = (label: string) =>
    tree.root.findAll((n) => typeof n.type === 'string' && n.props.accessibilityLabel === label).length;
  return { tree, words, spoken };
}
const fill = (tree: ReactTestRenderer) => {
  const { pct, style } = tree.root.findByType(GrowFill).props;
  return { pct, colour: StyleSheet.flatten(style).backgroundColor };
};

it('says what is left today, and draws how much of the goal is used', () => {
  const { tree, words, spoken } = render();
  expect(words).toEqual(['₹320 left today', 'Spent ₹480 · goal ₹800 a day', 'Edit goal']);
  expect(spoken('Spent 60% of today’s goal')).toBe(1);
  expect(fill(tree)).toEqual({ pct: 60, colour: theme.colors.data });
});

it('says how far past the goal a day went, with the whole bar in red', () => {
  const { tree, words, spoken } = render({ spentMinor: 120000 });
  expect(words[0]).toBe('₹400 over today’s goal');
  expect(spoken('Spent 150% of today’s goal')).toBe(1);
  expect(fill(tree)).toEqual({ pct: 100, colour: theme.colors.expenseText });
});

it('leaves out the bar while amounts are hidden, and today’s figures until they are read', () => {
  const hidden = render({ showBar: false });
  expect(hidden.tree.root.findAllByType(GrowFill)).toHaveLength(0);
  const unread = render({ spentMinor: null, showBar: false });
  expect(unread.words).toEqual(['Daily goal · under ₹800', 'Edit goal']);
});

it('opens the goal from its pill, whose touch area is larger than it is drawn', () => {
  const onEditGoal = jest.fn();
  const { tree } = render({ onEditGoal });
  const pill = tree.root.find(
    (n) => n.props.accessibilityLabel === 'Change daily goal' && n.props.onPress && n.props.hitSlop
  );
  act(() => pill.props.onPress());
  expect(onEditGoal).toHaveBeenCalledTimes(1);
  const { top, bottom } = pill.props.hitSlop;
  expect(StyleSheet.flatten(pill.props.style).minHeight + top + bottom).toBeGreaterThanOrEqual(44);
});
