/**
 * Every route screen opened as a person meets it: a fresh install, then a lived-in phone, with amounts shown
 * and hidden. A screen that throws, draws nothing, shows the crash fallback or a failed load, or prints
 * NaN/undefined/[object Object] fails.
 */
import { Text } from 'react-native';
import { create, act, ReactTestRenderer } from 'react-test-renderer';
import { createRealDataTestDb, AsyncDb } from '@/test-support/realDataTestDb';

// The first screen of each kind pays for loading its whole module tree; on a cold cache under a full run that can be slow.
jest.setTimeout(90000);

let mockDb: AsyncDb;
jest.mock('@/db/client', () => ({
  getDb: async () => mockDb,
}));
jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => true }));
const mockNeedsGate: { wait: Promise<void> | null } = { wait: null };
jest.mock('@/features/home/needsYouData', () => {
  const original = jest.requireActual('@/features/home/needsYouData');
  return {
    ...original,
    loadNeedsYou: async (...args: unknown[]) => {
      if (mockNeedsGate.wait) {
        await mockNeedsGate.wait;
        return { shown: [], dismissed: [] };
      }
      return original.loadNeedsYou(...args);
    },
  };
});
jest.mock('@/lib/haptics', () => ({
  haptics: { tap: jest.fn(), confirm: jest.fn(), warn: jest.fn(), select: jest.fn() },
}));
jest.mock('@/lib/notifications', () => ({
  rebuildNotifications: async () => true,
  rebuildFailed: () => false,
}));

jest.mock('react-native-keyboard-controller', () => ({
  KeyboardAvoidingView: require('react-native').View,
  useReanimatedKeyboardAnimation: () => ({ height: { get: () => 0 } }),
  useKeyboardState: () => false,
  KeyboardAwareScrollView: require('react-native').ScrollView,
  KeyboardStickyView: require('react-native').View,
  KeyboardProvider: ({ children }: { children: unknown }) => children,
}));

jest.mock('expo-router/react-navigation', () => ({ usePreventRemove: () => {} }));

let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => {
  const React = require('react');
  const noop = () => {};
  return {
    router: { push: noop, back: noop, replace: noop, navigate: noop, canGoBack: () => true, setParams: noop },
    useRouter: () => ({ push: noop, back: noop, replace: noop, navigate: noop, canGoBack: () => true }),
    useIsFocused: () => true,
    useLocalSearchParams: () => mockParams,
    useGlobalSearchParams: () => mockParams,
    useFocusEffect: (cb: () => void | (() => void)) => React.useEffect(cb, [cb]),
    useNavigation: () => ({
      setOptions: noop,
      addListener: () => noop,
      goBack: noop,
      getState: () => ({ routes: [], index: 0 }),
    }),
    useSegments: () => [],
    usePathname: () => '/',
    Stack: Object.assign(() => null, { Screen: () => null }),
    Tabs: Object.assign(() => null, { Screen: () => null }),
    Link: ({ children }: { children: unknown }) => children,
    Redirect: () => null,
  };
});
jest.mock('react-native-safe-area-context', () => {
  const inset = { top: 0, bottom: 0, left: 0, right: 0 };
  return {
    useSafeAreaInsets: () => inset,
    SafeAreaProvider: ({ children }: { children: unknown }) => children,
    SafeAreaView: ({ children }: { children: unknown }) => children,
  };
});
let mockHide = false;
jest.mock('@/theme/PrivacyContext', () => ({
  usePrivacy: () => ({ hideAmounts: mockHide, toggleHideAmounts: jest.fn() }),
  PrivacyProvider: ({ children }: { children: unknown }) => children,
}));

import { CREATE_TABLES_SQL } from '@/db/schema';
import { createAccount, createCategory, createTransaction } from '@/db/ledger';
import { createBudget } from '@/db/budgets';
import { createSavingsGoal, contributeToGoal } from '@/db/savingsGoals';
import { createRecurringRule } from '@/db/recurring';
import { archiveAccount } from '@/db/accounts';
import { archiveCategory } from '@/db/categories';
import { MAX_AMOUNT_MINOR } from '@/lib/amountLimits';
import { createLoan } from '@/db/loanRecords';
import { createPerson, addLedgerEntry } from '@/db/people';
import {
  resetSettingsCache,
  setDefaultCurrency,
  setHideSensitiveAmounts,
  setUserName,
  setHasOnboarded,
} from '@/db/settings';
import { UndoToastProvider } from '@/components/UndoToast';
import { toLocalIsoDate } from '@/lib/date';

const SCREENS: [string, () => { default: React.ComponentType }][] = [
  ['home', () => require('../../app/(tabs)/index')],
  ['activity', () => require('../../app/(tabs)/transactions')],
  ['add', () => require('../../app/add-transaction')],
  ['plan', () => require('../../app/recurring')],
  ['reports', () => require('../../app/reports')],
  ['profile', () => require('../../app/profile')],
  ['backup', () => require('../../app/backup')],
  ['budgets', () => require('@/features/budgets/BudgetsWorkspace')],
  ['categories', () => require('../../app/categories')],
  ['category detail', () => require('../../app/category/[id]')],
  ['garden', () => require('../../app/garden')],
  ['loans', () => require('@/features/loans/LoansWorkspace')],
  ['notification settings', () => require('../../app/notification-settings')],
  ['notifications', () => require('../../app/notifications')],
  ['people', () => require('../../app/people')],
  ['recently deleted', () => require('../../app/recently-deleted')],
  ['recurring', () => require('@/features/recurring/RecurringWorkspace')],
  ['savings goals', () => require('@/features/goals/GoalsWorkspace')],
  ['split', () => require('../../app/split')],
  ['tidy up', () => require('../../app/tidy-up')],
  ['you', () => require('../../app/profile')],
  ['investments', () => require('../../app/investments')],
  ['export', () => require('../../app/export')],
  ['add by chat', () => require('../../app/add-chat')],
];

const daysAgo = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return toLocalIsoDate(d);
};
const monthsAgo = (n: number, day = 5) => {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - n);
  d.setDate(day);
  return toLocalIsoDate(d);
};

async function freshDb() {
  mockDb = createRealDataTestDb();
  await mockDb.execAsync(CREATE_TABLES_SQL);
  resetSettingsCache();
  await setDefaultCurrency('INR');
}

let seededCategoryId = '';
async function livedIn() {
  await freshDb();
  await setUserName('Tester');
  await setHasOnboarded(true);
  const bank = (
    await createAccount({ name: 'Bank', type: 'bank', currency: 'INR', openingBalanceMinor: 5_000_000 })
  ).id;
  const cash = (
    await createAccount({ name: 'Cash', type: 'cash', currency: 'INR', openingBalanceMinor: 200_000 })
  ).id;
  const pot = (
    await createAccount({ name: 'Pot', type: 'savings', currency: 'INR', openingBalanceMinor: 1_000_000 })
  ).id;
  const card = (
    await createAccount({
      name: 'Card',
      type: 'credit_card',
      currency: 'INR',
      openingBalanceMinor: 0,
      creditLimitMinor: 10_000_000,
      statementDay: 5,
      dueDay: 25,
    })
  ).id;
  const salary = (await createCategory({ name: 'Salary', kind: 'income' })).id;
  const food = (await createCategory({ name: 'Food', kind: 'expense' })).id;
  const rent = (await createCategory({ name: 'Rent', kind: 'expense' })).id;
  const stocks = (await createCategory({ name: 'Stocks', kind: 'expense', isSensitive: true })).id;
  seededCategoryId = food;

  for (let m = 5; m >= 0; m--) {
    await createTransaction({
      type: 'income',
      accountId: bank,
      categoryId: salary,
      amountMinor: 8_000_000,
      date: monthsAgo(m, 1),
    });
    await createTransaction({
      type: 'expense',
      accountId: bank,
      categoryId: rent,
      amountMinor: 2_500_000,
      date: monthsAgo(m, 3),
    });
    await createTransaction({
      type: 'expense',
      accountId: cash,
      categoryId: food,
      amountMinor: 120_000 + m * 1000,
      date: monthsAgo(m, 9),
      note: 'Lunch',
    });
    await createTransaction({
      type: 'expense',
      accountId: bank,
      categoryId: stocks,
      amountMinor: 300_000,
      date: monthsAgo(m, 12),
    });
  }
  await createTransaction({
    type: 'expense',
    accountId: card,
    categoryId: food,
    amountMinor: 450_000,
    date: daysAgo(2),
    note: 'Dinner',
  });
  await createTransaction({
    type: 'income',
    accountId: bank,
    categoryId: food,
    amountMinor: 50_000,
    date: daysAgo(1),
    isRefund: true,
  });
  await createTransaction({
    type: 'transfer',
    accountId: bank,
    toAccountId: pot,
    amountMinor: 500_000,
    date: daysAgo(4),
  });
  await createTransaction({
    type: 'expense',
    accountId: cash,
    categoryId: food,
    amountMinor: 25_000,
    date: daysAgo(0),
    note: 'Tea',
  });

  await createBudget({ categoryId: food, limitAmountMinor: 600_000, rollover: true });
  await createSavingsGoal({
    name: 'Trip',
    targetAmountMinor: 5_000_000,
    targetDate: null,
    linkedAccountId: pot,
    tracksAccount: true,
  });
  await createSavingsGoal({
    name: 'Phone',
    targetAmountMinor: 3_000_000,
    targetDate: monthsAgo(-6),
    linkedAccountId: null,
  });
  await createRecurringRule({
    type: 'expense',
    accountId: bank,
    categoryId: rent,
    amountMinor: 2_500_000,
    frequency: 'monthly',
    intervalCount: 1,
    nextRunDate: daysAgo(-3),
  });
  await createLoan({
    direction: 'borrowed',
    counterparty: 'Home bank',
    principalMinor: 20_000_000,
    interestRateAnnualBp: 850,
    tenureMonths: 120,
    startDate: monthsAgo(8, 10),
    linkedAccountId: bank,
  });
  const friend = await createPerson({ name: 'Test friend' });
  await addLedgerEntry({
    personId: friend.id,
    amountMinor: 100_000, // positive: they owe the user
    date: daysAgo(6),
  });
}

const LONG = 'Very long name '.repeat(14);

async function awkward() {
  await freshDb();
  const bank = (await createAccount({ name: LONG, type: 'bank', currency: 'INR', openingBalanceMinor: 0 }))
    .id;
  const usd = (
    await createAccount({ name: 'Dollar', type: 'bank', currency: 'USD', openingBalanceMinor: 123_456 })
  ).id;
  const old = (
    await createAccount({ name: 'Old wallet', type: 'cash', currency: 'INR', openingBalanceMinor: 1000 })
  ).id;
  const pot = (await createAccount({ name: 'Pot', type: 'savings', currency: 'INR', openingBalanceMinor: 0 }))
    .id;
  const income = (await createCategory({ name: 'Pay', kind: 'income' })).id;
  const food = (await createCategory({ name: LONG, kind: 'expense' })).id;
  const gone = (await createCategory({ name: 'Retired', kind: 'expense' })).id;
  const emoji = (await createCategory({ name: 'Café ☕ العربية', kind: 'expense' })).id;
  seededCategoryId = food;
  const tx = createTransaction;

  await tx({
    type: 'expense',
    accountId: bank,
    categoryId: food,
    amountMinor: 1,
    date: daysAgo(0),
    note: "x'); DROP TABLE transactions;-- " + LONG,
  });
  await tx({
    type: 'expense',
    accountId: bank,
    categoryId: emoji,
    amountMinor: MAX_AMOUNT_MINOR,
    date: daysAgo(1),
  });
  await tx({
    type: 'income',
    accountId: bank,
    categoryId: income,
    amountMinor: MAX_AMOUNT_MINOR,
    date: daysAgo(1),
  });
  await tx({ type: 'expense', accountId: usd, categoryId: food, amountMinor: 5_000, date: daysAgo(2) });
  await tx({ type: 'expense', accountId: old, categoryId: gone, amountMinor: 200, date: monthsAgo(2) });
  await tx({ type: 'expense', accountId: bank, categoryId: food, amountMinor: 10_000, date: '2000-01-01' });
  await tx({ type: 'expense', accountId: bank, categoryId: food, amountMinor: 10_000, date: '2099-12-31' });
  await tx({ type: 'expense', accountId: bank, categoryId: food, amountMinor: 10_000, date: '2024-02-29' });
  // A refund bigger than anything spent on that category this month.
  await tx({
    type: 'income',
    accountId: bank,
    categoryId: food,
    amountMinor: 900_000,
    date: daysAgo(0),
    isRefund: true,
  });
  await tx({ type: 'transfer', accountId: bank, toAccountId: pot, amountMinor: 700_000, date: daysAgo(0) });
  await archiveAccount(old);
  await archiveCategory(gone);

  await createBudget({ categoryId: food, limitAmountMinor: 100, rollover: true });
  await createBudget({ categoryId: emoji, limitAmountMinor: 100_000, rollover: false });
  const over = await createSavingsGoal({
    name: LONG,
    targetAmountMinor: 1000,
    targetDate: monthsAgo(3),
    linkedAccountId: null,
  });
  await contributeToGoal(over.id, 999_999);
  await createSavingsGoal({
    name: 'Tracks pot',
    targetAmountMinor: 100,
    targetDate: null,
    linkedAccountId: pot,
    tracksAccount: true,
  });
  await createRecurringRule({
    type: 'expense',
    accountId: bank,
    categoryId: food,
    amountMinor: 100,
    frequency: 'monthly',
    intervalCount: 1,
    nextRunDate: '2026-01-31',
    endDate: monthsAgo(2),
  });
  await createLoan({
    direction: 'borrowed',
    counterparty: 'Zero rate',
    principalMinor: 100_000,
    interestRateAnnualBp: 0,
    tenureMonths: 1,
    startDate: monthsAgo(3),
    linkedAccountId: bank,
  });
  await createLoan({
    direction: 'lent',
    counterparty: LONG,
    principalMinor: 5_000_000,
    interestRateAnnualBp: 1200,
    tenureMonths: 24,
    startDate: monthsAgo(1),
    linkedAccountId: bank,
  });
  await createLoan({
    direction: 'borrowed',
    counterparty: 'Paid off',
    principalMinor: 300_000,
    interestRateAnnualBp: 1000,
    tenureMonths: 3,
    startDate: monthsAgo(4),
    linkedAccountId: bank,
    alreadyPaidInstallments: 3,
  });
  const p1 = await createPerson({ name: LONG });
  await addLedgerEntry({ personId: p1.id, amountMinor: 100, date: daysAgo(1) });
  await addLedgerEntry({ personId: p1.id, amountMinor: -100, date: daysAgo(0) });
  const p2 = await createPerson({ name: 'I owe' });
  await addLedgerEntry({ personId: p2.id, amountMinor: -250_000, date: daysAgo(3) });
}

async function settle() {
  for (let i = 0; i < 6; i++) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 15));
    });
  }
}

function textOf(tree: ReactTestRenderer): string {
  return tree.root
    .findAllByType(Text)
    .map((n) =>
      [n.props.children]
        .flat(Infinity)
        .filter((c) => typeof c === 'string' || typeof c === 'number')
        .join('')
    )
    .join(' | ');
}

const BAD = [/NaN/, /undefined/, /\[object Object\]/, /-?Infinity(?! Glow)/];

/** The split page draws only what Add hands it, so opened on its own it is blank (SplitScreen.test.tsx has the rest). */
const BLANK = ['split'];
/** Only the category page reads an id; any other screen handed one would open on a record that is not there. */
const paramsFor = (name: string): Record<string, string> =>
  name === 'category detail' ? { id: seededCategoryId } : {};

function expectHealthy(name: string, tree: ReactTestRenderer, blank = BLANK.includes(name)) {
  const text = textOf(tree);
  expect({ name, crashed: text.includes('Something went wrong') }).toEqual({ name, crashed: false });
  expect({ name, failed: /Couldn’t (load|open|read)/.test(text) }).toEqual({ name, failed: false });
  expect({ name, blank: !/\p{L}/u.test(text) }).toEqual({ name, blank });
  for (const bad of BAD) {
    const m = bad.exec(text);
    expect({
      name,
      bad: String(bad),
      near: m ? text.slice(Math.max(0, m.index - 40), m.index + 40) : null,
    }).toEqual({
      name,
      bad: String(bad),
      near: null,
    });
  }
}

async function open(load: () => { default: React.ComponentType }) {
  const Screen = load().default;
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      <UndoToastProvider>
        <Screen />
      </UndoToastProvider>
    );
  });
  await settle();
  return tree;
}

describe('re-audit recurring privacy and currency regressions', () => {
  beforeEach(async () => {
    mockHide = false;
    mockParams = {};
    await freshDb();
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it.each(['home', 'plan', 'recurring'])(
    '%s keeps archived sensitive recurring amounts out of visible and spoken output',
    async (name) => {
      const bank = await createAccount({
        name: 'Bank',
        type: 'bank',
        currency: 'INR',
        openingBalanceMinor: 0,
      });
      const parent = await createCategory({ name: 'Private parent', kind: 'expense', isSensitive: true });
      const child = await createCategory({ name: 'Private child', kind: 'expense', parentId: parent.id });
      const publicCategory = await createCategory({ name: 'Public bill', kind: 'expense' });
      for (const [categoryId, amountMinor] of [
        [child.id, 9876500],
        [publicCategory.id, 12300],
      ] as const) {
        await createRecurringRule({
          type: 'expense',
          accountId: bank.id,
          categoryId,
          amountMinor,
          frequency: 'monthly',
          intervalCount: 1,
          nextRunDate: toLocalIsoDate(new Date()),
        });
      }
      await archiveCategory(parent.id);
      mockHide = true;
      const tree = await open(SCREENS.find(([key]) => key === name)![1]);
      try {
        expectHealthy(name, tree);
        expect(textOf(tree)).toContain('₹123');
        expect(textOf(tree)).not.toContain('₹98,765');
        const spoken = tree.root
          .findAll((n) => typeof n.props.accessibilityLabel === 'string')
          .map((n) => n.props.accessibilityLabel)
          .join(' | ');
        expect(spoken).not.toContain('₹98,765');
      } finally {
        act(() => tree.unmount());
      }
    }
  );

  it.each(['home', 'recurring'])(
    '%s scopes recurring summaries and upcoming calculations to INR',
    async (name) => {
      const category = await createCategory({ name: 'Subscription', kind: 'expense' });
      const ruleIds: Record<string, string> = {};
      for (const currency of ['INR', 'USD']) {
        const bank = await createAccount({ name: currency, type: 'bank', currency, openingBalanceMinor: 0 });
        const r = await createRecurringRule({
          type: 'expense',
          accountId: bank.id,
          categoryId: category.id,
          amountMinor: 10000,
          frequency: 'monthly',
          intervalCount: 1,
          nextRunDate: toLocalIsoDate(new Date()),
        });
        ruleIds[currency] = r.id;
      }
      const tree = await open(SCREENS.find(([key]) => key === name)![1]);
      try {
        expectHealthy(name, tree);
        if (name === 'recurring') {
          expect(textOf(tree)).toContain('₹100');
          expect(textOf(tree)).toContain('$100');
        } else if (name === 'home') {
          const { HomeComingUp } = require('@/features/home/HomeComingUp');
          expect(
            tree.root.findByType(HomeComingUp).props.upcoming.items.map((i: { key: string }) => i.key)
          ).toEqual([ruleIds.INR]);
        }
      } finally {
        act(() => tree.unmount());
      }
    }
  );
});

describe('every screen on a brand-new install', () => {
  beforeEach(async () => {
    mockHide = false;
    mockParams = {};
    await freshDb();
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  it.each(SCREENS)('%s opens with nothing in it', async (name, load) => {
    const tree = await open(load);
    // The recurring list is a section of Scheduled: with no rules it leaves itself out.
    expectHealthy(name, tree, [...BLANK, 'recurring'].includes(name));
    act(() => tree.unmount());
  });
});

/** Hides amounts for the screens and for what they read, as the eye button does. */
async function setHidden(hidden: boolean) {
  mockHide = hidden;
  await setHideSensitiveAmounts(hidden);
}

/** One figure from the lived-in ledger each of these screens is about. */
const FIGURES: Record<string, string> = {
  home: '₹2,480',
  activity: '−₹250',
  plan: '₹25,000',
  reports: '₹80,000',
  profile: '₹15,000',
  you: '₹15,000',
  budgets: '₹6,000',
  loans: '₹2,00,000',
  notifications: '₹2,480',
  people: '₹1,000',
  recurring: '₹25,000',
  'savings goals': '₹50,000',
};

describe('every screen on a lived-in phone', () => {
  beforeAll(async () => {
    await livedIn();
  });
  beforeEach(async () => {
    await setHidden(false);
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  it.each(SCREENS)('%s opens on its data', async (name, load) => {
    mockParams = paramsFor(name);
    const tree = await open(load);
    expectHealthy(name, tree);
    if (FIGURES[name]) expect(textOf(tree)).toContain(FIGURES[name]);
    act(() => tree.unmount());
  });

  it.each(SCREENS)(
    '%s keeps savings and investments out of sight while amounts are hidden',
    async (name, load) => {
      await setHidden(true);
      mockParams = paramsFor(name);
      const tree = await open(load);
      expectHealthy(name, tree);
      // What the pot holds, and a month of the investment category.
      expect(textOf(tree)).not.toMatch(/₹(15,000|3,000)(?!\d)/);
      act(() => tree.unmount());
    }
  );
});

/**
 * Presses each button a screen shows, one at a time on a fresh copy of the screen, then looks at whatever opened. React's
 * own complaints count as failures here: two siblings with one key once drew the Reports charts twice.
 */
describe('every button on every screen of a lived-in phone', () => {
  const complaints: string[] = [];
  type Node = ReturnType<ReactTestRenderer['root']['find']>;
  const pressable = (n: Node) => typeof n.props.onPress === 'function' && typeof n.type !== 'string';
  const labelOf = (n: Node) =>
    String(
      n.props.accessibilityLabel ??
        n.props.title ??
        n.props.label ??
        n
          .findAllByType(Text)
          .map((t) => [t.props.children].flat(Infinity).join(''))
          .join(' ')
    );
  /** The innermost component of each button, by its spoken label. */
  const buttons = (tree: ReactTestRenderer) => {
    const found = new Map<string, Node>();
    for (const n of tree.root.findAll(pressable)) {
      if (n.props.disabled || n.findAll((m) => m !== n && pressable(m)).length > 0) continue;
      if (!found.has(labelOf(n))) found.set(labelOf(n), n);
    }
    return found;
  };

  beforeAll(async () => {
    await livedIn();
  });
  beforeEach(() => {
    mockHide = false;
    complaints.length = 0;
    jest.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
      const text = args.map(String).join(' ');
      if (/same key|Cannot update a component|unmounted|Invalid prop|Failed prop/.test(text)) {
        complaints.push(text.slice(0, 300));
      }
    });
  });
  afterEach(() => jest.restoreAllMocks());

  it.each(SCREENS.filter(([name]) => !['split', 'notification settings'].includes(name)))(
    '%s',
    async (name, load) => {
      mockParams = paramsFor(name);
      let tree = await open(load);
      const labels = [...buttons(tree).keys()].slice(0, 25);
      for (const label of labels) {
        const button = buttons(tree).get(label);
        if (!button) continue;
        await act(async () => {
          await button.props.onPress({
            nativeEvent: { locationX: 1, locationY: 1 },
            stopPropagation() {},
            preventDefault() {},
          });
        });
        await act(async () => {
          await new Promise((r) => setTimeout(r, 20));
        });
        expectHealthy(`${name}, after “${label}”`, tree);
        expect({ label, complaints }).toEqual({ label, complaints: [] });
        act(() => tree.unmount());
        tree = await open(load);
      }
      act(() => tree.unmount());
    }
  );
});

describe('every screen on a phone full of awkward data', () => {
  beforeAll(async () => {
    await awkward();
  });
  beforeEach(async () => {
    await setHidden(false);
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  it.each(SCREENS)('%s copes', async (name, load) => {
    mockParams = paramsFor(name);
    const tree = await open(load);
    expectHealthy(name, tree);
    act(() => tree.unmount());
  });

  it.each(SCREENS)('%s copes with amounts hidden', async (name, load) => {
    await setHidden(true);
    mockParams = paramsFor(name);
    const tree = await open(load);
    expectHealthy(name, tree);
    act(() => tree.unmount());
  });
});

describe('Home, stepping between months on a lived-in phone', () => {
  it('does not restore the active account card of an archived foreign account', async () => {
    const foreign = await createAccount({
      name: 'Archived USD history',
      type: 'bank',
      currency: 'USD',
      openingBalanceMinor: 0,
    });
    const date = new Date();
    await createTransaction({
      type: 'expense',
      accountId: foreign.id,
      categoryId: seededCategoryId,
      amountMinor: 123400,
      date: toLocalIsoDate(new Date(date.getFullYear(), date.getMonth() + 1, 0)),
      note: 'Foreign history regression',
    });
    await archiveAccount(foreign.id);
    const tree = await open(SCREENS[0][1]);
    const { HomeAccounts } = require('@/features/home/HomeAccounts');
    expect(
      tree.root.findByType(HomeAccounts).props.accounts.some((a: { id: string }) => a.id === foreign.id)
    ).toBe(false);
    act(() => tree.unmount());
  });
  // The month card steps by swiping; a screen reader gets the same as two actions on its figure.
  const step = async (tree: ReactTestRenderer, dir: 'decrement' | 'increment') => {
    await act(async () => {
      tree.root
        .find(
          (n) =>
            Array.isArray(n.props.accessibilityActions) &&
            n.props.accessibilityActions.some((a: { name: string }) => a.name === 'decrement') &&
            typeof n.props.onAccessibilityAction === 'function'
        )
        .props.onAccessibilityAction({ nativeEvent: { actionName: dir } });
    });
  };
  // The header's pill is what names the month.
  const { periodShortLabel } = require('@/lib/period');
  const monthName = (offset: number) => periodShortLabel({ granularity: 'month', offset });

  beforeAll(async () => {
    await livedIn();
  });
  beforeEach(() => {
    mockHide = false;
    mockParams = {};
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  it('never shows a back month with this month’s bills, and carries the right leftover into it', async () => {
    const { getCarryInMinor, getPeriodSummary } = require('@/db/reports');
    const { formatMoney } = require('@/lib/money');
    const now = new Date();
    const first = (back: number) => toLocalIsoDate(new Date(now.getFullYear(), now.getMonth() - back, 1));
    const last = (back: number) => toLocalIsoDate(new Date(now.getFullYear(), now.getMonth() - back + 1, 0));
    const carry = await getCarryInMinor(first(1));
    const lastMonth = await getPeriodSummary({ start: first(1), end: last(1) });

    const tree = await open(SCREENS[0][1]);
    expect(textOf(tree)).toContain(monthName(0));
    expect(textOf(tree)).toContain('Bills left');

    await step(tree, 'decrement');
    await settle();

    const back = textOf(tree);
    expect(back).toContain(monthName(-1));
    expect(back).not.toContain('Bills left');
    expect(back).not.toContain('Short for bills');
    // The short caption names deductions; the expanded sum below retains income and carryover.
    expect(back).toContain('after spending and savings');
    // And the sum behind "How it adds up" itemises both.
    await act(async () => {
      tree.root
        .find((n) => n.props.accessibilityHint === 'How it adds up' && n.props.onPress)
        .props.onPress();
    });
    const sum = textOf(tree);
    expect(sum).toContain('Carried over');
    expect(sum).toContain(`+${formatMoney(carry)}`);
    expect(sum).toContain(formatMoney(lastMonth.incomeMinor));

    await step(tree, 'increment');
    await settle();
    const again = textOf(tree);
    expect(again).toContain(monthName(0));
    expect(again).toContain('Bills left');
    act(() => tree.unmount());
  });

  it('keeps the accounts on screen while stepping, instead of blanking them', async () => {
    const tree = await open(SCREENS[0][1]);
    expect(textOf(tree)).toContain('Bank');
    for (let i = 0; i < 4; i++) {
      await step(tree, 'decrement');
      expect(textOf(tree)).toContain('Your accounts');
      expect(textOf(tree)).toContain('Bank');
    }
    await settle();
    expect(textOf(tree)).toContain('Bank');
    for (let i = 0; i < 4; i++) await step(tree, 'increment');
    await settle();
    expect(textOf(tree)).toContain(monthName(0));
    expect(textOf(tree)).toContain('Bank');
    act(() => tree.unmount());
  });

  it('steps one month, not three, when three steps arrive before the page has redrawn', async () => {
    const tree = await open(SCREENS[0][1]);
    await act(async () => {
      for (let i = 0; i < 3; i++) {
        tree.root
          .find(
            (n) =>
              typeof n.props.onAccessibilityAction === 'function' &&
              n.props.accessibilityActions?.some((action: { name: string }) => action.name === 'decrement')
          )
          .props.onAccessibilityAction({ nativeEvent: { actionName: 'decrement' } });
      }
    });
    await settle();
    // Three taps before a re-render each ask for the month before the one on screen.
    expect(textOf(tree)).toContain(monthName(-1));
    act(() => tree.unmount());
  });
  it('is one screen, its sections in order, with three entries under Activity', async () => {
    const tree = await open(SCREENS[0][1]);
    const { Section } = require('@/components/Section');
    const titles = tree.root.findAllByType(Section).map((n) => n.props.title);
    expect(titles).toEqual(['Your accounts', 'Activity', 'Scheduled', 'More', 'Today']);
    const { RecentTransactionRow } = require('@/features/home/RecentTransactionRow');
    expect(tree.root.findAllByType(RecentTransactionRow)).toHaveLength(3);
    act(() => tree.unmount());
  });

  it('keeps Home entry actions working after stepping to another period', async () => {
    const { router } = require('expo-router');
    const push = jest.spyOn(router, 'push');
    const tree = await open(SCREENS[0][1]);
    await step(tree, 'decrement');
    await settle();
    const { HeroActions } = require('@/features/home/HeroActions');
    const action = tree.root
      .findByType(HeroActions)
      .findAll((n) => n.props.accessibilityLabel === 'Add expense' && n.props.onPress)[0];
    expect(action).toBeDefined();
    // Add opens the form or the chat, as the person chose: it reads that setting first.
    await act(async () => action.props.onPress());
    await settle();
    expect(push).toHaveBeenLastCalledWith('/add-transaction?type=expense');
    act(() => tree.unmount());
  });
});

describe('Home’s header, on a lived-in phone', () => {
  beforeAll(async () => {
    await livedIn();
  });
  beforeEach(() => {
    mockHide = false;
    mockParams = {};
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  it('brings the month’s figures back into view when the month is changed from the header, only if scrolled past', async () => {
    const tree = await open(SCREENS[0][1]);
    const { HomeHeader } = require('@/features/home/HomeHeader');
    const header = () => tree.root.findByType(HomeHeader);
    // Home's own list (the first scroller in the tree; the account tiles scroll sideways inside it).
    const { ScrollView } = require('react-native');
    const page = () => tree.root.findAllByType(ScrollView)[0];
    const scrollTo = () => page().instance.scrollTo as jest.Mock;
    const scrolledTo = (y: number) =>
      act(() => page().props.onScroll({ nativeEvent: { contentOffset: { y } } }));
    scrollTo().mockClear();
    // At the top the figures are on screen: changing the month there leaves the page where it is.
    await act(async () => header().props.onChange({ granularity: 'month', offset: -1 }));
    expect(scrollTo()).not.toHaveBeenCalled();
    // A swipe on figures still partly in view never moves the page.
    scrolledTo(140);
    const { ThisMonthHero } = require('@/features/home/ThisMonthHero');
    await act(async () => tree.root.findByType(ThisMonthHero).props.onStep(1));
    expect(scrollTo()).not.toHaveBeenCalled();
    // Scrolled past them, the header folds, and its + and small figure take over.
    scrolledTo(300);
    expect(header().props.folded).toBe(true);
    expect(header().props.headline).toEqual(
      expect.objectContaining({ amount: expect.stringContaining('₹') })
    );
    // A page let go part way through the fold settles open or folded.
    expect(page().props.snapToOffsets).toEqual([header().props.fold]);
    expect(page().props.snapToEnd).toBe(false);
    scrolledTo(0);
    expect(header().props.folded).toBe(false);
    // Scrolled past them, the header's pill brings them back.
    scrolledTo(300);
    await act(async () => header().props.onChange({ granularity: 'month', offset: -2 }));
    expect(scrollTo()).toHaveBeenCalledWith({ y: 0, animated: false });
    act(() => tree.unmount());
  });
});

describe('Home when the data cannot be read', () => {
  beforeAll(async () => {
    await livedIn();
  });
  beforeEach(() => {
    mockHide = false;
    mockParams = {};
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  it('says so with a way to retry, and does not tell someone with accounts that theirs is a fresh start', async () => {
    const { PrimaryButton } = require('@/components/PrimaryButton');
    const fail = jest.spyOn(mockDb, 'getAllAsync').mockRejectedValue(new Error('db locked'));
    const tree = await open(SCREENS[0][1]);
    const shown = textOf(tree);
    expect(shown).toContain('Couldn’t load your data');
    expect(shown).not.toContain('Add your first account');
    const retry = tree.root.findAllByType(PrimaryButton).find((b) => b.props.title === 'Retry');
    expect(retry).toBeDefined();
    // The data comes back: trying again shows it and clears the notice.
    fail.mockRestore();
    await act(async () => retry!.props.onPress());
    await settle();
    expect(textOf(tree)).toContain('Bank');
    expect(textOf(tree)).not.toContain('Couldn’t load your data');
    act(() => tree.unmount());
  });
});

describe('Plan links open the selected existing flow', () => {
  beforeAll(async () => {
    await livedIn();
  });
  beforeEach(() => {
    mockHide = false;
    mockParams = {};
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  it('opens the selected savings goal and can close it without changing the ledger', async () => {
    const { listSavingsGoals } = require('@/db/savingsGoals');
    const goal = (await listSavingsGoals())[0];
    mockParams = { goal: goal.id };
    const tree = await open(() => require('../../app/savings-goals'));
    const { GoalOverviewModal } = require('@/features/goals/GoalOverviewModal');
    const { GoalDetailModal } = require('@/features/goals/GoalDetailModal');
    const { PrimaryButton } = require('@/components/PrimaryButton');
    const detail = tree.root.findByType(GoalOverviewModal);
    expect(detail.props.goal.id).toBe(goal.id);
    await act(async () => {
      tree.root
        .findAllByType(PrimaryButton)
        .find((n) => n.props.title === 'Edit goal')!
        .props.onPress();
    });
    expect(tree.root.findByType(GoalDetailModal).props.goal.id).toBe(goal.id);
    await act(async () => {
      tree.root.findByType(GoalDetailModal).props.onClose();
    });
    await act(async () => {
      detail.props.onClose();
    });
    expect(tree.root.findAllByType(GoalOverviewModal)).toHaveLength(0);
    expect((await listSavingsGoals()).find((g: { id: string }) => g.id === goal.id)).toEqual(goal);
    act(() => tree.unmount());
  });

  it('opens goal creation directly without creating a goal', async () => {
    mockParams = { add: '1' };
    const { listSavingsGoals } = require('@/db/savingsGoals');
    const before = await listSavingsGoals();
    const tree = await open(() => require('../../app/savings-goals'));
    const { AddGoalModal } = require('@/features/goals/AddGoalModal');
    expect(tree.root.findByType(AddGoalModal).props.visible).toBe(true);
    expect(await listSavingsGoals()).toEqual(before);
    act(() => tree.unmount());
  });

  it('opens the selected budget overview before its existing edit sheet', async () => {
    const { listBudgetsForMonth } = require('@/db/budgets');
    const budget = (await listBudgetsForMonth())[0];
    mockParams = { budget: budget.budget.id };
    const tree = await open(() => require('../../app/budgets'));
    const { AddBudgetModal } = require('@/features/budgets/AddBudgetModal');
    const { BudgetDetailModal } = require('@/features/budgets/BudgetDetailModal');
    const { PrimaryButton } = require('@/components/PrimaryButton');
    expect(tree.root.findByType(BudgetDetailModal).props.progress.budget.id).toBe(budget.budget.id);
    expect(tree.root.findByType(AddBudgetModal).props.visible).toBe(false);
    await act(async () => {
      tree.root
        .findAllByType(PrimaryButton)
        .find((n) => n.props.title === 'Edit limit')!
        .props.onPress();
    });
    const editors = tree.root.findAllByType(AddBudgetModal).filter((n) => n.props.visible);
    expect(editors).toHaveLength(1);
    expect(editors[0].props.editing.budget.id).toBe(budget.budget.id);
    act(() => tree.unmount());
  });

  it('opens budget creation directly', async () => {
    mockParams = { add: '1' };
    const tree = await open(() => require('../../app/budgets'));
    const { AddBudgetModal } = require('@/features/budgets/AddBudgetModal');
    expect(tree.root.findByType(AddBudgetModal).props.visible).toBe(true);
    expect(tree.root.findByType(AddBudgetModal).props.editing).toBeNull();
    act(() => tree.unmount());
  });

  it('opens a loan overview without starting its payment flow', async () => {
    const { listLoans } = require('@/db/loans');
    const loan = (await listLoans())[0];
    mockParams = { loan: loan.id };
    const tree = await open(() => require('../../app/loans'));
    const { LoanDetailModal } = require('@/features/loans/LoanDetailModal');
    expect(tree.root.findByType(LoanDetailModal).props.loan.id).toBe(loan.id);
    expect(tree.root.findByType(LoanDetailModal).props.startWithPay).toBe(false);
    act(() => tree.unmount());
  });
});

it('updates Home daily remaining after save/edit/deletion without a refund refilling the allowance', async () => {
  await freshDb();
  mockHide = false;
  mockParams = {};
  const { setDailySpendingGoal } = require('@/db/settings');
  const { updateTransaction, deleteTransaction } = require('@/db/ledger');
  const { emitTransactionsChanged } = require('@/lib/dataEvents');
  await setDailySpendingGoal(50000);
  const bank = await createAccount({
    name: 'Today bank',
    type: 'bank',
    currency: 'INR',
    openingBalanceMinor: 100000,
  });
  const food = await createCategory({ name: 'Today food', kind: 'expense' });
  const tree = await open(SCREENS[0][1]);
  try {
    expect(textOf(tree)).toContain('₹500 left today');
    let expense!: Awaited<ReturnType<typeof createTransaction>>;
    await act(async () => {
      expense = await createTransaction({
        type: 'expense',
        accountId: bank.id,
        categoryId: food.id,
        amountMinor: 7000,
        date: toLocalIsoDate(new Date()),
      });
      emitTransactionsChanged();
      await settle();
    });
    expect(textOf(tree)).toContain('₹430 left');
    await act(async () => {
      await updateTransaction(expense.id, {
        type: 'expense',
        accountId: bank.id,
        categoryId: food.id,
        amountMinor: 10000,
        date: toLocalIsoDate(new Date()),
      });
      emitTransactionsChanged();
      await settle();
    });
    expect(textOf(tree)).toContain('₹400 left');
    await act(async () => {
      await createTransaction({
        type: 'income',
        isRefund: true,
        accountId: bank.id,
        categoryId: food.id,
        amountMinor: 2000,
        date: toLocalIsoDate(new Date()),
      });
      emitTransactionsChanged();
      await settle();
    });
    expect(textOf(tree)).toContain('₹400 left');
    await act(async () => {
      await deleteTransaction(expense.id);
      emitTransactionsChanged();
      await settle();
    });
    expect(textOf(tree)).toContain('₹500 left today');
  } finally {
    act(() => tree.unmount());
  }
});

it('refreshes daily remaining together with the current month after period navigation', async () => {
  await freshDb();
  mockHide = false;
  mockParams = {};
  const { setDailySpendingGoal } = require('@/db/settings');
  const { ThisMonthHero } = require('@/features/home/ThisMonthHero');
  await setDailySpendingGoal(50000);
  const bank = await createAccount({
    name: 'Period bank',
    type: 'bank',
    currency: 'INR',
    openingBalanceMinor: 100000,
  });
  const food = await createCategory({ name: 'Period food', kind: 'expense' });
  const tree = await open(SCREENS[0][1]);
  try {
    expect(textOf(tree)).toContain('₹500 left today');
    await createTransaction({
      type: 'expense',
      accountId: bank.id,
      categoryId: food.id,
      amountMinor: 7000,
      date: toLocalIsoDate(new Date()),
    });
    await act(async () => {
      tree.root.findByType(ThisMonthHero).props.onStep(-1);
      await settle();
    });
    await act(async () => {
      tree.root.findByType(ThisMonthHero).props.onStep(1);
      await settle();
    });
    expect(tree.root.findByType(ThisMonthHero).props.spentMinor).toBe(7000);
    expect(textOf(tree)).toContain('₹430 left');
  } finally {
    act(() => tree.unmount());
  }
});

it('refreshes today spending when Home returns from the background without navigation', async () => {
  await freshDb();
  mockHide = false;
  mockParams = {};
  const { AppState } = require('react-native');
  const { setDailySpendingGoal } = require('@/db/settings');
  const callbacks: ((state: string) => void)[] = [];
  const subscription = jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, callback) => {
    callbacks.push(callback as (state: string) => void);
    return { remove: jest.fn() };
  });
  await setDailySpendingGoal(50000);
  const bank = await createAccount({
    name: 'Foreground bank',
    type: 'bank',
    currency: 'INR',
    openingBalanceMinor: 100000,
  });
  const food = await createCategory({ name: 'Foreground food', kind: 'expense' });
  const tree = await open(SCREENS[0][1]);
  try {
    expect(textOf(tree)).toContain('₹500 left today');
    act(() => callbacks.forEach((callback) => callback('background')));
    await createTransaction({
      type: 'expense',
      accountId: bank.id,
      categoryId: food.id,
      amountMinor: 7000,
      date: toLocalIsoDate(new Date()),
    });
    await act(async () => {
      callbacks.forEach((callback) => callback('active'));
      await settle();
    });
    expect(textOf(tree)).toContain('₹430 left');
    expect(textOf(tree)).toContain('₹70 spent of ₹500 goal');
  } finally {
    act(() => tree.unmount());
    subscription.mockRestore();
  }
});

it('renders Home financial content while secondary housekeeping is still pending', async () => {
  const { AppState } = require('react-native');
  const subscription = jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove: jest.fn() });
  await freshDb();
  mockHide = false;
  mockParams = {};
  let release!: () => void;
  mockNeedsGate.wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  const tree = await open(SCREENS.find(([name]) => name === 'home')![1]);
  try {
    const { HomeSkeleton } = require('@/features/home/HomeSkeleton');
    expect(tree.root.findAllByType(HomeSkeleton)).toHaveLength(0);
    expect(textOf(tree)).toContain('Add your first account');
    expectHealthy('Home before housekeeping', tree);
  } finally {
    await act(async () => {
      release();
      await Promise.resolve();
    });
    mockNeedsGate.wait = null;
    act(() => tree.unmount());
    subscription.mockRestore();
  }
});

it('opens goal setup from the empty state without creating a goal on cancel', async () => {
  const { AppState } = require('react-native');
  const subscription = jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove: jest.fn() });
  await freshDb();
  mockHide = false;
  mockParams = {};
  const { listSavingsGoals } = require('@/db/savingsGoals');
  const tree = await open(SCREENS.find(([name]) => name === 'savings goals')![1]);
  try {
    const { PrimaryButton } = require('@/components/PrimaryButton');
    const { AddGoalModal } = require('@/features/goals/AddGoalModal');
    act(() =>
      tree.root
        .findAllByType(PrimaryButton)
        .find((n) => n.props.title === 'Add a goal')!
        .props.onPress()
    );
    expect(tree.root.findByType(AddGoalModal).props.visible).toBe(true);
    act(() => tree.root.findByType(AddGoalModal).props.onClose());
    expect(tree.root.findByType(AddGoalModal).props.visible).toBe(false);
    expect(await listSavingsGoals()).toEqual([]);
  } finally {
    act(() => tree.unmount());
    subscription.mockRestore();
  }
});

it('opens recurring setup from the Plan header', async () => {
  const { AppState } = require('react-native');
  const subscription = jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove: jest.fn() });
  await freshDb();
  mockHide = false;
  mockParams = { tab: 'upcoming', upcoming: 'recurring' };
  await createAccount({ name: 'Bank', type: 'bank', currency: 'INR', openingBalanceMinor: 0 });
  const tree = await open(SCREENS.find(([name]) => name === 'plan')![1]);
  try {
    const { RuleModal } = require('@/features/recurring/RuleModal');
    const press = (label: string) =>
      act(() =>
        tree.root.findAll((n) => n.props.accessibilityLabel === label && n.props.onPress)[0].props.onPress()
      );
    press('Add a scheduled entry');
    expect(tree.root.findAllByType(RuleModal).some((node) => node.props.visible)).toBe(true);
  } finally {
    act(() => tree.unmount());
    mockParams = {};
    subscription.mockRestore();
  }
});

// Keep this at the end of the file: restoring the AppState spy clears React Native's own mocked
// `addEventListener`, so every test after it would get no subscription back.
it('says so, and shows the suggestion again, when hiding it could not be saved', async () => {
  const { AppState } = require('react-native');
  const subscription = jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove: jest.fn() });
  await freshDb();
  mockHide = false;
  mockParams = {};
  const bank = (await createAccount({ name: 'Bank', type: 'bank', currency: 'INR', openingBalanceMinor: 0 }))
    .id;
  const subscriptions = (await createCategory({ name: 'Subscriptions', kind: 'expense' })).id;
  await createTransaction({
    type: 'expense',
    accountId: bank,
    categoryId: subscriptions,
    amountMinor: 64_900,
    date: toLocalIsoDate(new Date()),
  });
  const hide = jest
    .spyOn(require('@/db/settings/dismissed'), 'hideSubscriptionSuggestion')
    .mockRejectedValueOnce(new Error('disk full'));
  const alert = jest.spyOn(require('@/components/AppDialog'), 'showAlert').mockImplementation(() => {});
  const tree = await open(SCREENS.find(([name]) => name === 'recurring')![1]);
  try {
    const hideButton = () =>
      tree.root.find((n) => /^Hide /.test(String(n.props.accessibilityLabel)) && !!n.props.onPress);
    await act(async () => hideButton().props.onPress());
    await settle();
    expect(alert).toHaveBeenCalledWith('Couldn’t hide it', 'disk full');
    // Back on the list: it was not saved, so it is not gone.
    expect(hideButton()).toBeTruthy();
  } finally {
    act(() => tree.unmount());
    subscription.mockRestore();
    hide.mockRestore();
    alert.mockRestore();
  }
});
