/** The daily goal sheet on Home: what it offers, how it saves and clears, and that it rejects an empty amount. */
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { Text, TextInput } from 'react-native';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/components/ModalSheet', () => ({
  ModalSheet: ({
    children,
    footer,
    visible,
  }: {
    children: React.ReactNode;
    footer: React.ReactNode;
    visible: boolean;
  }) =>
    visible ? (
      <>
        {children}
        {footer}
      </>
    ) : null,
  SheetLink: ({ label, onPress }: { label: string; onPress: () => void }) => {
    const { Pressable, Text: T } = require('react-native');
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}>
        <T>{label}</T>
      </Pressable>
    );
  },
}));
const mockSet = jest.fn(async () => {});
jest.mock('@/db/settings', () => ({ setDailySpendingGoal: (...a: unknown[]) => mockSet(...(a as [])) }));

import { DailyGoalSheet } from './DailyGoalSheet';

const texts = (t: ReactTestRenderer) =>
  t.root.findAllByType(Text).map((n) => [n.props.children].flat().join(''));
const press = async (t: ReactTestRenderer, label: string) => {
  const node = t.root
    .findAll(
      (n) =>
        typeof n.props.onPress === 'function' &&
        (n.props.accessibilityLabel === label ||
          n.findAllByType(Text).some((x) => [x.props.children].flat().join('') === label))
    )
    .at(-1)!;
  await act(async () => node.props.onPress());
};
function render(goalMinor: number | null, extra: { onSaved?: () => void; onClose?: () => void } = {}) {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <DailyGoalSheet
        visible
        goalMinor={goalMinor}
        currency="INR"
        paceMinor={16200}
        onClose={extra.onClose ?? jest.fn()}
        onSaved={extra.onSaved ?? jest.fn()}
      />
    );
  });
  return tree;
}
beforeEach(() => mockSet.mockClear());

it('mentions what the month allows a day, and offers quick amounts', () => {
  const shown = texts(render(null));
  expect(shown.some((t) => t.includes('about') && t.includes('a day from here'))).toBe(true);
  expect(shown.filter((t) => t.startsWith('₹')).length).toBeGreaterThanOrEqual(4);
});

it('rejects an empty amount without saving', async () => {
  const tree = render(50000);
  await act(async () => tree.root.findByType(TextInput).props.onChangeText(''));
  await press(tree, 'Save goal');
  // Under the amount it is about (and scrolled into view), not down beside Save.
  const shown = texts(tree);
  expect(shown.indexOf('Enter a valid daily amount')).toBeLessThan(shown.indexOf('Remove the goal'));
  expect(shown).toContain('Enter a valid daily amount');
  expect(mockSet).not.toHaveBeenCalled();
});

it('saves a quick amount, tells Home and closes', async () => {
  const onSaved = jest.fn();
  const onClose = jest.fn();
  const tree = render(null, { onSaved, onClose });
  const pick = tree.root
    .findAll(
      (n) =>
        typeof n.props.onPress === 'function' &&
        n.findAllByType(Text).some((x) => [x.props.children].flat().join('').replace(/\D/g, '') === '2000')
    )
    .at(-1)!;
  await act(async () => pick.props.onPress());
  await press(tree, 'Save goal');
  expect(mockSet).toHaveBeenCalledWith(200000);
  expect(onSaved).toHaveBeenCalled();
  expect(onClose).toHaveBeenCalled();
});

it('saves once for two taps in the same frame', async () => {
  const tree = render(50000);
  const save = tree.root.findAll((n) => n.props.title === 'Save goal' && n.props.onPress)[0];
  await act(async () => {
    save.props.onPress();
    save.props.onPress();
  });
  expect(mockSet).toHaveBeenCalledTimes(1);
});

it('clears a saved goal', async () => {
  const onSaved = jest.fn();
  const tree = render(50000, { onSaved });
  await press(tree, 'Remove the goal');
  expect(mockSet).toHaveBeenCalledWith(null);
  expect(onSaved).toHaveBeenCalled();
});
