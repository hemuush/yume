/**
 * Savings goals assembled on a real database: which sheets open, and what does not make the goal rows behind them redraw.
 * The rows are counted through a wrapper that renders the real card; the sheets are stand-ins that record what they got.
 */
import { AllocationPreview } from '@/features/goals/AllocationPreview';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { createRealDataTestDb, type AsyncDb } from '@/test-support/realDataTestDb';

jest.setTimeout(90000);

let mockDb: AsyncDb;
jest.mock('@/db/client', () => ({ getDb: async () => mockDb }));
jest.mock('@/components/UndoToast', () => ({ useUndoToast: () => ({ show: jest.fn() }) }));
jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('@/components/AppHeader', () => ({ HeaderUserButton: () => null, HeaderIconButton: () => null }));
jest.mock('@/components/CountUpAmount', () => ({ CountUpAmount: () => null }));
// The page's own sheet (the goal letter) and the others are not under test (and pull in the keyboard controller's native module).
jest.mock('@/components/AmountField', () => ({ AmountField: () => null }));
jest.mock('@/components/ModalSheet', () => ({
  ModalSheet: ({
    title,
    children,
    footer,
  }: {
    title: string;
    children: React.ReactNode;
    footer: React.ReactNode;
  }) =>
    title === 'Record purchase' ||
    title === 'Add a wish' ||
    title === 'Wish details' ||
    title === 'Delete permanently' ? (
      <>
        {children}
        {footer}
      </>
    ) : null,
}));
// Every focus effect the page has registered; "showing the screen again" runs them and keeps what they return to undo.
const mockFocus = new Set<() => void | (() => void)>();
const mockUndo: (() => void)[] = [];
let mockView: string | undefined;
const mockClearShares = jest.fn();
jest.mock('expo-sharing', () => ({
  getSharedPayloads: () => [{ shareType: 'text', value: 'Lamp - https://shop.example/lamp' }],
  clearSharedPayloads: () => mockClearShares(),
}));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: jest.fn(), setParams: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => ({ view: mockView }),
  useFocusEffect: (cb: () => void | (() => void)) => {
    mockFocus.add(cb);
    require('react').useEffect(cb, [cb]);
  },
}));
jest.mock('react-native-safe-area-context', () => {
  const inset = { top: 0, bottom: 0, left: 0, right: 0 };
  return {
    useSafeAreaInsets: () => inset,
    SafeAreaProvider: ({ children }: { children: unknown }) => children,
  };
});

const mockDrawn: { cards: string[]; hero: number } = { cards: [], hero: 0 };
const mockSheet: {
  editing: string | null;
  closeEditing: (() => void) | null;
  contributing: string | null;
  closeContribute: (() => void) | null;
  adding: boolean;
  closeAdd: (() => void) | null;
} = {
  editing: null,
  closeEditing: null,
  contributing: null,
  closeContribute: null,
  adding: false,
  closeAdd: null,
};
jest.mock('@/features/goals/GoalTile', () => {
  const actual = jest.requireActual('@/features/goals/GoalTile');
  const { memo } = require('react');
  return {
    GoalTile: memo(function MockGoalTile(props: { goal: { name: string } }) {
      mockDrawn.cards.push(props.goal.name);
      return actual.GoalTile.type(props);
    }),
  };
});
// The totals card draws its saved figure once each time it is drawn.
jest.mock('@/features/goals/GoalsHero', () => {
  const actual = jest.requireActual('@/features/goals/GoalsHero');
  return {
    GoalsHero: (props: unknown) => {
      mockDrawn.hero++;
      return actual.GoalsHero(props);
    },
  };
});
jest.mock('@/features/goals/GoalOverviewModal', () => ({
  GoalOverviewModal: (props: { goal: { name: string }; onClose: () => void }) => {
    mockSheet.editing = props.goal.name;
    mockSheet.closeEditing = props.onClose;
    return null;
  },
}));
jest.mock('@/features/goals/ContributeModal', () => ({
  ContributeModal: (props: { goal: { name: string } | null; onClose: () => void }) => {
    mockSheet.contributing = props.goal?.name ?? null;
    mockSheet.closeContribute = props.onClose;
    return null;
  },
}));
jest.mock('@/features/goals/AddGoalModal', () => ({
  AddGoalModal: (props: { visible: boolean; onClose: () => void }) => {
    mockSheet.adding = props.visible;
    mockSheet.closeAdd = props.onClose;
    return null;
  },
}));

import { CREATE_TABLES_SQL } from '@/db/schema';
import { contributeToGoal, createSavingsGoal, listSavingsGoals } from '@/db/savingsGoals';
import { clearReadCache } from '@/db/readCache';
import { resetSettingsCache, setDefaultCurrency, setHasOnboarded, setUserName } from '@/db/settings';
import { changeWishState, listWishes, saveWish } from '@/db/wishlist';
import { readWishlist } from '@/features/goals/wishlistData';
import { WishSheet } from '@/features/goals/WishSheet';
import { AddButton } from '@/components/AddButton';
import SavingsGoalsScreen from '@/features/goals/GoalsWorkspace';

let mounted: ReactTestRenderer | null = null;
const ids: Record<string, string> = {};

async function seed() {
  mockDb = createRealDataTestDb();
  await mockDb.execAsync(CREATE_TABLES_SQL);
  resetSettingsCache();
  clearReadCache();
  await setDefaultCurrency('INR');
  await setUserName('Tester');
  await setHasOnboarded(true);
  for (const [name, target, saved] of [
    ['Goa trip', 10_000_000, 2_000_000],
    ['New phone', 3_000_000, 500_000],
    ['Emergency fund', 50_000_000, 10_000_000],
  ] as const) {
    const goal = await createSavingsGoal({
      name,
      targetAmountMinor: target,
      targetDate: null,
      linkedAccountId: null,
    });
    ids[name] = goal.id;
    await contributeToGoal(goal.id, saved);
  }
}

const settle = (ms = 0) =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
async function openGoals() {
  await act(async () => {
    mounted = create(<SavingsGoalsScreen />);
  });
  await settle(50);
  await settle(50);
  return mounted!;
}
const showAgain = () =>
  act(async () => {
    mockFocus.forEach((cb) => {
      const undo = cb();
      if (typeof undo === 'function') mockUndo.push(undo);
    });
  });
const card = (tree: ReactTestRenderer, goalName: string) =>
  tree.root.findAll((n) => n.props.goal?.name === goalName && typeof n.props.onOpen === 'function')[0];
const tapCard = (tree: ReactTestRenderer, goalName: string) =>
  act(() => {
    const c = card(tree, goalName);
    c.props.onOpen(c.props.goal);
  });
const tapContribute = (tree: ReactTestRenderer, goalName: string) =>
  act(() => {
    const c = card(tree, goalName);
    c.props.onContribute(c.props.goal);
  });

beforeEach(async () => {
  mockView = undefined;
  mockClearShares.mockClear();
  mockFocus.clear();
  Object.assign(mockDrawn, { cards: [], hero: 0 });
  Object.assign(mockSheet, {
    editing: null,
    closeEditing: null,
    contributing: null,
    closeContribute: null,
    adding: false,
    closeAdd: null,
  });
  await seed();
});
afterEach(() => {
  if (mounted) act(() => mounted!.unmount());
  mounted = null;
  // A focus effect that was run by hand leaves its timer (the one to the next midnight) until undone.
  mockUndo.splice(0).forEach((undo) => undo());
});

it('lists each goal once, and opens its details, its add-money sheet and the new-goal form', async () => {
  const tree = await openGoals();
  expect(new Set(mockDrawn.cards)).toEqual(new Set(['Goa trip', 'New phone', 'Emergency fund']));
  tapCard(tree, 'New phone');
  expect(mockSheet.editing).toBe('New phone');
  act(() => mockSheet.closeEditing!());
  tapContribute(tree, 'Goa trip');
  expect(mockSheet.contributing).toBe('Goa trip');
  act(() => mockSheet.closeContribute!());
  expect(mockSheet.contributing).toBeNull();
  act(() => tree.root.findByType(AddButton).props.onPress());
  expect(mockSheet.adding).toBe(true);
  act(() => mockSheet.closeAdd!());
  expect(mockSheet.adding).toBe(false);
});

it('does not redraw the goal rows or the totals when a sheet opens or closes', async () => {
  const tree = await openGoals();
  await settle(200);
  const drawn = { cards: mockDrawn.cards.length, hero: mockDrawn.hero };
  expect(drawn.cards).toBeGreaterThan(0);
  expect(drawn.hero).toBeGreaterThan(0);
  tapCard(tree, 'New phone');
  act(() => mockSheet.closeEditing!());
  tapContribute(tree, 'Goa trip');
  act(() => mockSheet.closeContribute!());
  act(() => tree.root.findByType(AddButton).props.onPress());
  act(() => mockSheet.closeAdd!());
  expect({ cards: mockDrawn.cards.length, hero: mockDrawn.hero }).toEqual(drawn);
});

it('draws nothing again for a reload that found the same goals', async () => {
  await openGoals();
  await settle(200);
  const drawn = { cards: mockDrawn.cards.length, hero: mockDrawn.hero };
  clearReadCache();
  await showAgain();
  await settle(100);
  await settle(100);
  expect({ cards: mockDrawn.cards.length, hero: mockDrawn.hero }).toEqual(drawn);
});

it('draws only the goal that changed when money is added to one', async () => {
  await openGoals();
  await settle(200);
  const drawn = mockDrawn.cards.length;
  await contributeToGoal(ids['New phone'], 100_000);
  clearReadCache();
  await showAgain();
  await settle(100);
  await settle(100);
  expect(mockDrawn.cards.slice(drawn)).toEqual(['New phone']);
});

it('opens a shared link once as a draft and discards it on cancel', async () => {
  mockView = 'share';
  const tree = await openGoals();
  await settle(80);
  const sheet = tree.root.findByType(WishSheet);
  expect(sheet.props.shared).toEqual({ name: 'Lamp', url: 'https://shop.example/lamp' });
  expect(mockClearShares).toHaveBeenCalledTimes(1);
  act(() => sheet.props.close());
  await showAgain();
  await settle(80);
  expect(tree.root.findAllByType(WishSheet)).toHaveLength(0);
  expect(await listWishes()).toEqual([]);
});

it('opens Wishlist from a reminder without creating a draft', async () => {
  mockView = 'wishlist';
  const tree = await openGoals();
  await settle(80);
  expect(card(tree, 'New phone')).toBeUndefined();
  expect(tree.root.findAllByType(WishSheet)).toHaveLength(0);
  act(() => tree.root.findByType(AddButton).props.onPress());
  expect(tree.root.findByType(WishSheet).props.shared).toBeFalsy();
  expect(mockClearShares).not.toHaveBeenCalled();
});

it('keeps wishes out of savings cards and opens the right sheet for each tab', async () => {
  for (const name of ['Desk', 'Lamp'])
    await saveWish({
      name,
      price: 50000,
      account: null,
      reserved: 0,
      target: null,
      priority: 'normal',
      category: null,
      url: '',
      note: '',
    });
  const tree = await openGoals();
  const tap = (label: string) =>
    act(() => {
      tree.root
        .findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0]
        .props.onPress();
    });
  expect(mockDrawn.cards).not.toContain('Desk');
  tap('Wishlist');
  await settle(80);
  expect(card(tree, 'New phone')).toBeUndefined();
  tap('Arrange wishlist');
  tap('Move Lamp down');
  act(() => {
    tree.root
      .findAll((n) => n.props.title === 'Save order' && typeof n.props.onPress === 'function')[0]
      .props.onPress();
  });
  await settle(120);
  expect((await listWishes()).map((w) => w.name)).toEqual(['Desk', 'Lamp']);
  act(() => {
    tree.root.findByType(AddButton).props.onPress();
  });
  expect(tree.root.findByType(WishSheet).props.item).toBeUndefined();
  act(() => tree.root.findByType(WishSheet).props.close());
  act(() => {
    tree.root
      .findAll(
        (n) => n.props.accessibilityLabel?.startsWith?.('Open Desk,') && typeof n.props.onPress === 'function'
      )[0]
      .props.onPress();
  });
  expect(tree.root.findByType(WishSheet).props.item.name).toBe('Desk');
  act(() => tree.root.findByType(WishSheet).props.close());
  tap('Savings goals');
  expect(card(tree, 'New phone')).toBeTruthy();
});

it('sets the rest of a wish aside from its own account in one tap, and only when the account can cover it', async () => {
  await mockDb.execAsync(
    "INSERT INTO accounts(id,type,name,currency,opening_balance_minor) VALUES ('pot','savings','Savings pot','INR',50000)"
  );
  const wish = {
    reminder: null,
    category: null,
    priority: 'normal',
    note: '',
    url: '',
    account: 'pot',
  } as const;
  await saveWish({ ...wish, name: 'Fan', price: 30000, reserved: 10000, target: '2020-01-31' });
  await saveWish({ ...wish, name: 'Sofa', price: 90000, reserved: 10000, target: null });
  mockView = 'wishlist';
  const tree = await openGoals();
  await settle(80);
  const chips = () =>
    tree.root.findAll(
      (n) => n.props.accessibilityLabel?.startsWith?.('Set aside ') && typeof n.props.onPress === 'function'
    );
  const labels = () => new Set(chips().map((n) => n.props.accessibilityLabel));
  // 30,000 is free: enough for the fan's 20,000, not for the sofa's 80,000.
  expect([...labels()]).toEqual(['Set aside ₹200 for Fan']);
  expect(
    tree.root.findAll((n) => /^Open Fan, .*Date passed/.test(n.props.accessibilityLabel ?? '')).length
  ).toBeGreaterThan(0);
  act(() => chips()[0].props.onPress());
  await settle(150);
  expect((await listWishes()).find((w) => w.name === 'Fan')?.reserved).toBe(30000);
  expect(labels().size).toBe(0);
});

it('requires confirmation before permanently deleting a removed wish', async () => {
  await saveWish({
    name: 'Lamp',
    price: 50000,
    account: null,
    reserved: 0,
    target: null,
    priority: 'normal',
    category: null,
    url: '',
    note: '',
  });
  await changeWishState((await listWishes())[0], 'remove');
  mockView = 'wishlist';
  const tree = await openGoals();
  await settle(80);
  const tap = (label: string) =>
    act(() => {
      tree.root
        .findAll(
          (n) =>
            typeof n.props.onPress === 'function' &&
            (n.props.title === label || n.props.accessibilityLabel?.startsWith?.(label))
        )[0]
        .props.onPress();
    });
  tap('Removed');
  tap('Open Lamp,');
  await settle(60);
  tap('Delete permanently');
  expect(await listWishes()).toHaveLength(1);
  tap('Delete permanently');
  await settle(120);
  expect(await listWishes()).toHaveLength(0);
  expect(tree.root.findAllByType(WishSheet)).toHaveLength(0);
});

it('previews a wishlist reservation and refreshes the following goal without reopening Goals', async () => {
  await mockDb.execAsync(
    "INSERT INTO accounts(id,type,name,currency,opening_balance_minor) VALUES ('pot','savings','Savings pot','INR',5000000), ('pay','bank','Spending','INR',2000000)"
  );
  await createSavingsGoal({
    name: 'Home deposit',
    targetAmountMinor: 4700000,
    targetDate: null,
    linkedAccountId: 'pot',
    tracksAccount: true,
  });
  mockView = 'wishlist';
  const tree = await openGoals();
  act(() => tree.root.findByType(AddButton).props.onPress());
  const field = (label: string, value: string) =>
    act(() =>
      tree.root.findAll((n) => n.props.label === label && !!n.props.onChangeText)[0].props.onChangeText(value)
    );
  const tap = (label: string) =>
    act(() => {
      tree.root
        .findAll(
          (n) =>
            (n.props.label === label || n.props.accessibilityLabel === label || n.props.title === label) &&
            !!n.props.onPress
        )[0]
        .props.onPress();
    });
  field('Item name', 'Desk');
  field('Expected price', '6000');
  tap('Savings pot');
  await settle(80);
  field('Total to set aside for this wish', '5000');
  const text = () =>
    tree.root
      .findAll((n) => typeof n.type === 'string')
      .flatMap((n) => n.children.filter((c) => typeof c === 'string'))
      .join('');
  expect(text()).toMatch(/Home deposit · .*50,000.*→ .*45,000/);
  expect(text()).toMatch(/will fall .*2,000 below/);
  const limitButton = tree.root.findAll(
    (n) => n.props.title?.endsWith?.('and keep goal funded') && !!n.props.onPress
  )[0];
  act(() => {
    limitButton.props.onPress();
  });
  expect(text()).toMatch(/Home deposit · .*50,000.*→ .*47,000/);
  expect(text()).not.toContain('will fall');
  field('Total to set aside for this wish', '5000');
  tap('Add to wishlist');
  await settle(150);
  expect((await listWishes())[0]?.reserved).toBe(500000);
  tap('Savings goals');
  expect(card(tree, 'Home deposit').props.goal.currentAmountMinor).toBe(4500000);
  tap('Wishlist');
  await settle(100);
  act(() => {
    tree.root
      .findAll((n) => n.props.accessibilityLabel?.startsWith?.('Open Desk,') && !!n.props.onPress)[0]
      .props.onPress();
  });
  tap('Record purchase');
  await settle(100);
  expect(text()).toMatch(/Home deposit · .*45,000.*→ .*50,000/);
  act(() => {
    tree.root
      .findAll((n) => n.props.accessibilityLabel === 'Record savings transfer' && !!n.props.onChange)[0]
      .props.onChange(true);
  });
  expect(text()).toMatch(/Home deposit · .*45,000.*→ .*45,000/);
  field('Actual price', '4000');
  expect(text()).toMatch(/Home deposit · .*45,000.*→ .*46,000/);
});

it('does not offer a transfer that would spend another reservation', async () => {
  await mockDb.execAsync(
    "INSERT INTO accounts(id,type,name,currency,opening_balance_minor) VALUES ('pot','savings','Savings pot','INR',1100000),('pay','bank','Spending','INR',2000000)"
  );
  const goal = await createSavingsGoal({
    name: 'Rent',
    targetAmountMinor: 600000,
    targetDate: null,
    linkedAccountId: 'pot',
    reservesAccount: true,
  });
  await contributeToGoal(goal.id, 600000);
  await saveWish({
    name: 'Desk',
    price: 500000,
    reserved: 500000,
    account: 'pot',
    category: null,
    priority: 'normal',
    url: '',
    note: '',
    target: null,
  });
  const funded = await readWishlist();
  expect(funded.allocations.get('pot')?.reservedMinor).toBe(1100000);
  expect(funded.underfunded.size).toBe(0);
  expect(funded.groups.ready.map((w) => w.name)).toEqual(['Desk']);
  expect(funded.saved).toBe(500000);
  await mockDb.execAsync("UPDATE accounts SET opening_balance_minor=800000 WHERE id='pot'");
  const short = await readWishlist();
  expect(short.underfunded.has(funded.groups.ready[0].id)).toBe(true);
  expect(short.groups.ready).toHaveLength(0);
  expect(short.groups.saving.map((w) => w.name)).toEqual(['Desk']);
  expect(short.saved).toBe(funded.saved);
  expect(short.shortfall).toBe(300000);
  mockView = 'wishlist';
  const tree = await openGoals();
  act(() => {
    tree.root
      .findAll((n) => n.props.accessibilityLabel?.startsWith?.('Open Desk,') && !!n.props.onPress)[0]
      .props.onPress();
  });
  act(() => {
    tree.root.findAll((n) => n.props.title === 'Record purchase' && !!n.props.onPress)[0].props.onPress();
  });
  const toggle = () => tree.root.findAll((n) => n.props.accessibilityLabel === 'Record savings transfer');
  expect(toggle()).toHaveLength(0);
  const price = tree.root.findAll((n) => n.props.label === 'Actual price' && !!n.props.onChangeText)[0];
  act(() => {
    price.props.onChangeText('2000');
  });
  expect(toggle().length).toBeGreaterThan(0);
  act(() => {
    price.props.onChangeText('2000.01');
  });
  expect(toggle()).toHaveLength(0);
});

it('counts a shared account shortage once across wishes and a following goal', async () => {
  await mockDb.execAsync(
    "INSERT INTO accounts(id,type,name,currency,opening_balance_minor) VALUES ('pot','savings','Savings pot','INR',100000)"
  );
  await createSavingsGoal({
    name: 'Travel',
    targetAmountMinor: 120000,
    targetDate: null,
    linkedAccountId: 'pot',
    tracksAccount: true,
  });
  for (const name of ['Desk', 'Chair'])
    await saveWish({
      name,
      price: 40000,
      reserved: 40000,
      account: 'pot',
      category: null,
      priority: 'normal',
      url: '',
      note: '',
      target: null,
    });
  const funded = await readWishlist();
  expect(funded.saved).toBe(80000);
  expect(funded.shortfall).toBe(0);
  expect((await listSavingsGoals(true)).find((g) => g.name === 'Travel')?.currentAmountMinor).toBe(20000);
  await mockDb.execAsync("UPDATE accounts SET opening_balance_minor=60000 WHERE id='pot'");
  const short = await readWishlist();
  expect(short.underfunded.size).toBe(2);
  expect(short.shortfall).toBe(20000);
  expect(short.saved).toBe(80000);
  expect((await listSavingsGoals(true)).find((g) => g.name === 'Travel')?.currentAmountMinor).toBe(0);
});

it('explains releasing money and distinguishes held funds from new availability', async () => {
  const id = 'pot';
  await mockDb.execAsync(
    "INSERT INTO accounts(id,type,name,currency,opening_balance_minor) VALUES ('pot','savings','Savings pot','INR',100000)"
  );
  await saveWish({
    name: 'Desk',
    price: 50000,
    reserved: 40000,
    account: id,
    category: null,
    priority: 'normal',
    url: '',
    note: '',
    target: null,
  });
  const [item] = await listWishes();
  const preview = (balanceMinor: number, proposed = 20000) => (
    <AllocationPreview
      id={id}
      allocations={
        new Map([
          [
            id,
            {
              balanceMinor,
              reservedMinor: 40000,
              follower: { id: 'g', name: 'Travel', targetMinor: 120000 },
            },
          ],
        ])
      }
      item={item}
      proposed={proposed}
    />
  );
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(preview(100000));
  });
  expect(JSON.stringify(tree.toJSON())).toContain('Releasing money increases goal progress');
  act(() => tree.update(preview(30000)));
  expect(JSON.stringify(tree.toJSON())).toContain('no extra funds available');
  act(() => tree.update(preview(30000, 50000)));
  expect(JSON.stringify(tree.toJSON())).toContain('Account currently short by');
  expect(JSON.stringify(tree.toJSON())).toContain('You can keep up to');
  act(() => tree.unmount());
});
