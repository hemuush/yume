/** Home's Today row: today against the daily goal, and the garden pill. Made-up figures. */
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/components/SuuIllustration', () => ({ SuuIllustration: () => null }));
let mockHide = false;
jest.mock('@/theme/PrivacyContext', () => ({ usePrivacy: () => ({ hideAmounts: mockHide }) }));
const mockWarn = jest.fn();
jest.mock('@/lib/haptics', () => ({ haptics: { tap: jest.fn(), warn: () => mockWarn() } }));

import { GoalRing } from '@/components/GoalRing';
import { theme } from '@/constants/theme';
import { TodayRow } from './TodayRow';

const texts = (t: ReactTestRenderer) =>
  t.root.findAllByType(Text).map((n) => [n.props.children].flat().join(''));
function render(props: Partial<React.ComponentProps<typeof TodayRow>> = {}) {
  const onEditGoal = jest.fn();
  const onOpenGarden = jest.fn();
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <TodayRow
        goalMinor={200000}
        spentMinor={4700}
        streakDays={3}
        onEditGoal={onEditGoal}
        onOpenGarden={onOpenGarden}
        {...props}
      />
    );
  });
  return { tree, onEditGoal, onOpenGarden };
}
const press = (t: ReactTestRenderer, label: RegExp) =>
  act(() =>
    t.root
      .find((n) => typeof n.props.onPress === 'function' && label.test(n.props.accessibilityLabel ?? ''))
      .props.onPress()
  );
beforeEach(() => {
  mockHide = false;
  mockWarn.mockClear();
});

it('says what is left of the goal, and the goal itself', () => {
  const shown = texts(render().tree);
  expect(shown).toEqual(expect.arrayContaining(['₹1,953 left today', 'of ₹2,000 daily goal', '3 days']));
});

it('turns to what is over once today passes the goal', () => {
  const { tree } = render({ spentMinor: 234000 });
  expect(texts(tree)).toContain('₹340 over today');
  // The ring and the words turn the same red.
  expect(tree.root.findByType(GoalRing).props.color).toBe(theme.colors.expenseText);
});

it('invites a goal when there is none, and the garden pill shows no count', () => {
  const shown = texts(render({ goalMinor: null, streakDays: null }).tree);
  expect(shown).toEqual(expect.arrayContaining(['Set a daily goal', 'Garden']));
});

it('shows Garden while the streak is still loading', () => {
  const shown = texts(render({ streakDays: null }).tree);
  expect(shown).toContain('Garden');
  expect(shown).not.toContain('0 days');
});

it('opens the goal sheet from the left and the garden from the right', () => {
  const { tree, onEditGoal, onOpenGarden } = render();
  press(tree, /Edit daily goal/);
  expect(onEditGoal).toHaveBeenCalledTimes(1);
  press(tree, /Suu’s garden/);
  expect(onOpenGarden).toHaveBeenCalledTimes(1);
});

it('masks the amounts while amounts are hidden', () => {
  mockHide = true;
  const shown = texts(render().tree).join(' ');
  expect(shown).toContain('•••• left today');
  expect(shown).not.toMatch(/1,953|2,000/);
});

it('buzzes once when new spending takes today past the goal, and not for opening or a changed goal', () => {
  const row = (spentMinor: number, goalMinor = 200000) => (
    <TodayRow
      goalMinor={goalMinor}
      spentMinor={spentMinor}
      streakDays={3}
      onEditGoal={jest.fn()}
      onOpenGarden={jest.fn()}
    />
  );
  render({ spentMinor: 234000 });
  const { tree } = render({ spentMinor: 190000 });
  act(() => tree.update(row(190000, 100000)));
  expect(mockWarn).not.toHaveBeenCalled();
  act(() => tree.update(row(190000)));
  act(() => tree.update(row(224000)));
  expect(mockWarn).toHaveBeenCalledTimes(1);
  act(() => tree.update(row(250000)));
  expect(mockWarn).toHaveBeenCalledTimes(1);
});
