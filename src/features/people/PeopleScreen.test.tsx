/**
 * The Friends & Family screen on its own route: each person shows who owes
 * whom, and with no one added it invites the first person.
 */
import { create, act, ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';

jest.setTimeout(30000);

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, [cb]),
}));
const mockPeople = {
  current: [] as { id: string; name: string; balanceMinor: number; lastActivityDate: null }[],
};
jest.mock('@/db/people', () => ({ listPeople: async () => mockPeople.current }));
// The totals' count-up animation would keep ticking past the test's end.
jest.mock('@/components/CountUpAmount', () => ({ CountUpAmount: () => null }));
// The sheets aren't under test here (and pull in the keyboard controller's native module).
jest.mock('@/features/people/AddPersonModal', () => ({ AddPersonModal: () => null }));
jest.mock('@/features/people/PersonDetailModal', () => ({ PersonDetailModal: () => null }));

import PeopleScreen from '../../../app/people';

async function render() {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<PeopleScreen />);
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  return tree;
}
const texts = (tree: ReactTestRenderer) =>
  tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));

// Loads React Native's lazily-required components once, with a generous budget.
beforeAll(async () => {
  await render();
}, 180000);

describe('Friends & Family screen', () => {
  it('lists each person with who owes whom', async () => {
    mockPeople.current = [
      { id: 'p1', name: 'Aarav', balanceMinor: 90000, lastActivityDate: null },
      { id: 'p2', name: 'Meera', balanceMinor: -30000, lastActivityDate: null },
      { id: 'p3', name: 'Riya', balanceMinor: 0, lastActivityDate: null },
    ];
    const shown = texts(await render());
    expect(shown).toEqual(
      expect.arrayContaining([
        'Open balances',
        'Aarav',
        'owes you',
        'Meera',
        'you owe',
        '1 person, all square',
      ])
    );
  });

  it('puts the biggest open balances first, and settled people in their own list', async () => {
    mockPeople.current = [
      { id: 'p3', name: 'Riya', balanceMinor: 0, lastActivityDate: null },
      { id: 'p2', name: 'Meera', balanceMinor: 30000, lastActivityDate: null },
      { id: 'p1', name: 'Aarav', balanceMinor: 90000, lastActivityDate: null },
    ];
    const tree = await render();
    // Settled people fold away under their own row while others are open; opening it lists them.
    expect(texts(tree)).not.toContain('Riya');
    act(() =>
      tree.root
        .findAllByProps({ accessibilityRole: 'button' })
        .find((n) => n.props.accessibilityState?.expanded === false)!
        .props.onPress()
    );
    const shown = texts(tree);
    expect(shown.indexOf('Aarav')).toBeLessThan(shown.indexOf('Meera'));
    expect(shown.indexOf('Meera')).toBeLessThan(shown.indexOf('Riya'));
    // Tapping a tile opens the sheet; there is no second Settle up button on it.
    expect(shown.filter((t) => t === 'Settle up')).toHaveLength(0);
    expect(shown).toContain('No entries yet');
    expect(shown).toContain('Overall, you get back');
  });

  it('lists both directions together, with the totals on the top card', async () => {
    mockPeople.current = [
      { id: 'p2', name: 'Meera', balanceMinor: -30000, lastActivityDate: null },
      { id: 'p1', name: 'Aarav', balanceMinor: 90000, lastActivityDate: null },
    ];
    const shown = texts(await render());
    expect(shown.indexOf('Open balances')).toBeLessThan(shown.indexOf('Aarav'));
    expect(shown.indexOf('Aarav')).toBeLessThan(shown.indexOf('Meera'));
    expect(shown).toEqual(expect.arrayContaining(['Overall, you get back', '₹600', '₹900', '₹300']));
  });

  it('keeps a lone open person to a single row, without the top card', async () => {
    mockPeople.current = [{ id: 'p1', name: 'Aarav', balanceMinor: 240000, lastActivityDate: null }];
    const shown = texts(await render());
    expect(shown).toContain('Aarav');
    expect(shown).not.toContain('Settle up');
    expect(shown.filter((text) => text === 'owes you')).toHaveLength(1);
    expect(shown.some((t) => t.startsWith('Overall,'))).toBe(false);
  });

  it('shows no net line and no Settle up pill when everyone is settled', async () => {
    mockPeople.current = [{ id: 'p1', name: 'Aarav', balanceMinor: 0, lastActivityDate: null }];
    const shown = texts(await render());
    expect(shown).not.toContain('Settle up');
    expect(shown.some((t) => t.startsWith('Overall,'))).toBe(false);
  });

  it('invites the first person when no one is added', async () => {
    mockPeople.current = [];
    expect(texts(await render())).toContain('No one here yet');
  });
});

it('opens first-person setup directly from the empty state', async () => {
  mockPeople.current = [];
  const tree = await render();
  const { PrimaryButton } = require('@/components/PrimaryButton');
  const { AddPersonModal } = require('./AddPersonModal');
  act(() =>
    tree.root
      .findAllByType(PrimaryButton)
      .find((n) => n.props.title === 'Add a person')!
      .props.onPress()
  );
  expect(tree.root.findByType(AddPersonModal).props.visible).toBe(true);
  act(() => tree.unmount());
});

it('goes from adding a person to their sheet, ready to record what is owed', async () => {
  mockPeople.current = [];
  const tree = await render();
  const { AddPersonModal } = require('./AddPersonModal');
  const { PersonDetailModal } = require('./PersonDetailModal');
  await act(async () => tree.root.findByType(AddPersonModal).props.onCreated({ id: 'p9', name: 'Zoya' }));
  expect(tree.root.findByType(AddPersonModal).props.visible).toBe(false);
  expect(tree.root.findByType(PersonDetailModal).props.person).toMatchObject({ id: 'p9', balanceMinor: 0 });
  act(() => tree.unmount());
});

it('finds settled and open people together, and restores the collapsed list on clear', async () => {
  mockPeople.current = ['Mina', 'Mira', 'Arun', 'Ana', 'Pia'].map((name, i) => ({
    id: String(i),
    name,
    balanceMinor: i === 1 ? 0 : 9000,
    lastActivityDate: null,
  }));
  const tree = await render();
  const search = (term: string) =>
    act(() => tree.root.findByProps({ accessibilityLabel: 'Find a person' }).props.onChangeText(term));
  search(' MI ');
  expect(texts(tree)).toEqual(expect.arrayContaining(['Mina', 'Mira']));
  expect(texts(tree)).not.toContain('Arun');
  search('zzz');
  expect(texts(tree)).toContain('No matches for “zzz”');
  act(() => tree.root.findByProps({ accessibilityLabel: 'Clear search' }).props.onPress());
  expect(texts(tree)).toContain('Arun');
  expect(texts(tree)).not.toContain('Mira');
  act(() => tree.unmount());
});
