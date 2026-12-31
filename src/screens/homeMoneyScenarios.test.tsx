/**
 * Home's money figures, one made-up ledger per case: the headline, each line of "How it adds up" with its label, sign
 * and number, and the accounts total. Some cases record what Home does today where a different answer could be wanted.
 */
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';
import { createRealDataTestDb, type AsyncDb } from '@/test-support/realDataTestDb';

jest.setTimeout(90000);

let mockDb: AsyncDb;
jest.mock('@/db/client', () => ({ getDb: async () => mockDb }));
jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('@/lib/haptics', () => ({
  haptics: { tap: jest.fn(), confirm: jest.fn(), warn: jest.fn(), select: jest.fn() },
}));
jest.mock('@/lib/notifications', () => ({ rebuildNotifications: async () => true }));
jest.mock('react-native-keyboard-controller', () => ({
  KeyboardAvoidingView: require('react-native').View,
  useReanimatedKeyboardAnimation: () => ({ height: { get: () => 0 } }),
  useKeyboardState: () => false,
  KeyboardAwareScrollView: require('react-native').ScrollView,
  KeyboardStickyView: require('react-native').View,
  KeyboardProvider: ({ children }: { children: unknown }) => children,
}));
jest.mock('expo-router/react-navigation', () => ({ usePreventRemove: () => {} }));
const mockRouter = { push: jest.fn(), navigate: jest.fn(), back: jest.fn(), setParams: jest.fn() };
/** What runs when Home is shown, kept so a test can show it again. */
const mockFocusEffects = new Set<() => void | (() => void)>();
jest.mock('expo-router', () => ({
  router: mockRouter,
  useRouter: () => mockRouter,
  useLocalSearchParams: () => ({}),
  useFocusEffect: (cb: () => void | (() => void)) =>
    require('react').useEffect(() => {
      mockFocusEffects.add(cb);
      const stop = cb();
      return () => {
        mockFocusEffects.delete(cb);
        stop?.();
      };
    }, [cb]),
  useNavigation: () => ({ setOptions: jest.fn(), addListener: () => jest.fn(), goBack: jest.fn() }),
}));
jest.mock('react-native-safe-area-context', () => {
  const inset = { top: 0, bottom: 0, left: 0, right: 0 };
  return {
    useSafeAreaInsets: () => inset,
    SafeAreaProvider: ({ children }: { children: unknown }) => children,
  };
});
let mockHideAmounts = false;
jest.mock('@/theme/PrivacyContext', () => ({
  usePrivacy: () => ({ hideAmounts: mockHideAmounts, toggleHideAmounts: jest.fn() }),
  PrivacyProvider: ({ children }: { children: unknown }) => children,
}));

// The sheets behind the page play no part here.
jest.mock('@/features/home/AccountSummarySheet', () => ({ AccountSummarySheet: () => null }));
jest.mock('@/features/transactions/TransactionDetailModal', () => ({ TransactionDetailModal: () => null }));
jest.mock('@/features/profile/AccountDetailModal', () => ({ AccountDetailModal: () => null }));
jest.mock('@/features/profile/AddAccountModal', () => ({ AddAccountModal: () => null }));

import { CREATE_TABLES_SQL } from '@/db/schema';
import { createAccount, createCategory, createTransaction, updateAccount } from '@/db/ledger';
import { createRecurringRule, runDueRecurringRules } from '@/db/recurring';
import { contributeToGoal, createSavingsGoal } from '@/db/savingsGoals';
import { resetSettingsCache, setDefaultCurrency, setHasOnboarded, setUserName } from '@/db/settings';
import { clearReadCache } from '@/db/readCache';
import { UndoToastProvider } from '@/components/UndoToast';
import { HeroFigure } from '@/features/home/HeroFigure';
import { WorkingRow } from '@/features/home/WorkingRow';
import { formatMoneyDisplay } from '@/lib/money';
import HomeScreen from '../../app/(tabs)/index';

async function helpers(today: string, opening: number) {
  const bank = (
    await createAccount({ name: 'Bank', type: 'bank', currency: 'INR', openingBalanceMinor: opening * 100 })
  ).id;
  const pot = (await createAccount({ name: 'Pot', type: 'savings', currency: 'INR' })).id;
  const food = (await createCategory({ name: 'Food', kind: 'expense' })).id;
  const salary = (await createCategory({ name: 'Salary', kind: 'income' })).id;

  const paise = (rupees: number) => Math.round(rupees * 100);
  const inc = (n: number, date: string) =>
    createTransaction({ type: 'income', accountId: bank, categoryId: salary, amountMinor: paise(n), date });
  const exp = (n: number, date: string) =>
    createTransaction({ type: 'expense', accountId: bank, categoryId: food, amountMinor: paise(n), date });
  const refund = (n: number, date: string) =>
    createTransaction({
      type: 'income',
      isRefund: true,
      accountId: bank,
      categoryId: food,
      amountMinor: paise(n),
      date,
    });
  const move = (from: string, to: string, n: number, date: string) =>
    createTransaction({ type: 'transfer', accountId: from, toAccountId: to, amountMinor: paise(n), date });
  const save = (n: number, date: string) => move(bank, pot, n, date);
  const take = (n: number, date: string) => move(pot, bank, n, date);
  const potHas = async (n: number) => {
    await updateAccount(pot, { name: 'Pot', type: 'savings', openingBalanceMinor: paise(n) });
  };
  const goal = async (n: number) => {
    const g = await createSavingsGoal({
      name: 'Trip',
      targetAmountMinor: paise(20000),
      targetDate: null,
      linkedAccountId: bank,
      reservesAccount: true,
    });
    await contributeToGoal(g.id, paise(n));
  };
  const invest = async (n: number, date: string) => {
    const fund = (await createAccount({ name: 'Fund', type: 'savings', tracked: true })).id;
    await move(bank, fund, n, date);
  };
  const repeatSalary = (n: number, date: string) =>
    createRecurringRule({
      type: 'income',
      accountId: bank,
      categoryId: salary,
      amountMinor: paise(n),
      frequency: 'monthly',
      intervalCount: 1,
      nextRunDate: date,
    });
  const runRepeats = () => runDueRecurringRules(today);

  return { inc, exp, refund, save, take, potHas, goal, invest, repeatSalary, runRepeats };
}
type Helpers = Awaited<ReturnType<typeof helpers>>;

interface Scenario {
  name: string;
  today: string;
  opening?: number;
  hide?: boolean;
  back?: boolean;
  setup: (h: Helpers) => Promise<unknown>;
  shows: { label: string; figure: string; rows: string[][]; inHand: string };
}

const SCENARIOS: Scenario[] = [
  {
    name: 'A refund bigger than the month’s spending',
    today: '2026-11-20',
    setup: async ({ inc, exp, refund }: Helpers) => {
      await inc(50000, '2026-10-01');
      await exp(20000, '2026-10-05');
      await refund(20000, '2026-11-03');
      await exp(500, '2026-11-04');
    },
    shows: {
      label: 'Left to spend',
      figure: '₹49,500',
      rows: [
        ['Income', '₹0'],
        ['Carried over', '+₹30,000'],
        ['Spent', '+₹19,500'],
        ['Saved', '₹0'],
        ['Left to spend', '₹49,500'],
        ['Likely spent by 30 Nov', 'about ₹0'],
      ],
      inHand: '₹49,500',
    },
  },
  {
    name: 'Saved only',
    today: '2026-12-15',
    setup: async ({ inc, exp, save }: Helpers) => {
      await inc(50000, '2026-12-01');
      await exp(30000, '2026-12-05');
      await save(10000, '2026-12-06');
    },
    shows: {
      label: 'Left to spend',
      figure: '₹10,000',
      rows: [
        ['Income', '₹50,000'],
        ['Spent', '−₹30,000'],
        ['Saved', '−₹10,000'],
        ['Left to spend', '₹10,000'],
        ['Likely spent by 31 Dec', 'about ₹62,000'],
      ],
      inHand: '₹10,000',
    },
  },
  {
    name: 'Taken out only',
    today: '2026-12-15',
    setup: async ({ inc, exp, take, potHas }: Helpers) => {
      await potHas(100000);
      await inc(20000, '2026-12-01');
      await exp(22000, '2026-12-05');
      await take(5000, '2026-12-06');
    },
    shows: {
      label: 'Left to spend',
      figure: '₹3,000',
      rows: [
        ['Income', '₹20,000'],
        ['Spent', '−₹22,000'],
        ['Taken from savings', '+₹5,000'],
        ['Left to spend', '₹3,000'],
        ['Likely spent by 31 Dec', 'about ₹45,500'],
      ],
      inHand: '₹3,000',
    },
  },
  {
    name: 'Saved and took out, saved more',
    today: '2026-12-15',
    setup: async ({ inc, exp, save, take }: Helpers) => {
      await inc(50000, '2026-12-01');
      await exp(30000, '2026-12-05');
      await save(10000, '2026-12-06');
      await take(4000, '2026-12-08');
    },
    shows: {
      label: 'Left to spend',
      figure: '₹14,000',
      rows: [
        ['Income', '₹50,000'],
        ['Spent', '−₹30,000'],
        ['Saved', '−₹6,000'],
        ['Left to spend', '₹14,000'],
        ['Likely spent by 31 Dec', 'about ₹62,000'],
      ],
      inHand: '₹14,000',
    },
  },
  {
    name: 'Saved and took out, took out more',
    today: '2026-12-15',
    setup: async ({ inc, exp, save, take, potHas }: Helpers) => {
      await potHas(100000);
      await inc(30000, '2026-12-01');
      await exp(32000, '2026-12-05');
      await save(4000, '2026-12-06');
      await take(10000, '2026-12-08');
    },
    shows: {
      label: 'Left to spend',
      figure: '₹4,000',
      rows: [
        ['Income', '₹30,000'],
        ['Spent', '−₹32,000'],
        ['Taken from savings', '+₹6,000'],
        ['Left to spend', '₹4,000'],
        ['Likely spent by 31 Dec', 'about ₹66,100'],
      ],
      inHand: '₹4,000',
    },
  },
  {
    name: 'Saved and took out the same',
    today: '2026-12-15',
    setup: async ({ inc, exp, save, take }: Helpers) => {
      await inc(50000, '2026-12-01');
      await exp(30000, '2026-12-05');
      await save(5000, '2026-12-06');
      await take(5000, '2026-12-08');
    },
    shows: {
      label: 'Left to spend',
      figure: '₹20,000',
      rows: [
        ['Income', '₹50,000'],
        ['Spent', '−₹30,000'],
        ['Saved', '₹0'],
        ['Left to spend', '₹20,000'],
        ['Likely spent by 31 Dec', 'about ₹62,000'],
      ],
      inHand: '₹20,000',
    },
  },
  {
    name: 'No savings at all',
    today: '2026-12-15',
    setup: async ({ inc, exp }: Helpers) => {
      await inc(50000, '2026-12-01');
      await exp(30000, '2026-12-05');
    },
    shows: {
      label: 'Left to spend',
      figure: '₹20,000',
      rows: [
        ['Income', '₹50,000'],
        ['Spent', '−₹30,000'],
        ['Saved', '₹0'],
        ['Left to spend', '₹20,000'],
        ['Likely spent by 31 Dec', 'about ₹62,000'],
      ],
      inHand: '₹20,000',
    },
  },
  {
    name: 'Took out savings, no income',
    today: '2026-12-15',
    setup: async ({ exp, take, potHas }: Helpers) => {
      await potHas(100000);
      await exp(3000, '2026-12-05');
      await take(5000, '2026-12-04');
    },
    shows: {
      label: 'Left to spend',
      figure: '₹2,000',
      rows: [
        ['Income', '₹0'],
        ['Spent', '−₹3,000'],
        ['Taken from savings', '+₹5,000'],
        ['Left to spend', '₹2,000'],
        ['Likely spent by 31 Dec', 'about ₹6,200'],
      ],
      inHand: '₹2,000',
    },
  },
  {
    name: 'Kept for a goal in your bank',
    today: '2026-12-15',
    setup: async ({ inc, exp, goal }: Helpers) => {
      await inc(50000, '2026-12-01');
      await exp(20000, '2026-12-05');
      await goal(8000);
    },
    shows: {
      label: 'Left to spend',
      figure: '₹22,000',
      rows: [
        ['Income', '₹50,000'],
        ['Spent', '−₹20,000'],
        ['Saved', '₹0'],
        ['Kept for goals', '−₹8,000'],
        ['Left to spend', '₹22,000'],
        ['Likely spent by 31 Dec', 'about ₹41,300'],
      ],
      inHand: '₹30,000',
    },
  },
  {
    name: 'Moved to an investment',
    today: '2026-12-15',
    setup: async ({ inc, exp, invest }: Helpers) => {
      await inc(50000, '2026-12-01');
      await exp(30000, '2026-12-05');
      await invest(6000, '2026-12-06');
    },
    shows: {
      label: 'Left to spend',
      figure: '₹14,000',
      rows: [
        ['Income', '₹50,000'],
        ['Spent', '−₹30,000'],
        ['Saved', '−₹6,000'],
        ['Left to spend', '₹14,000'],
        ['Likely spent by 31 Dec', 'about ₹62,000'],
      ],
      inHand: '₹14,000',
    },
  },
  {
    name: 'Money carried over',
    today: '2026-12-15',
    setup: async ({ inc, exp }: Helpers) => {
      await inc(40000, '2026-11-01');
      await exp(35000, '2026-11-05');
      await inc(50000, '2026-12-01');
      await exp(30000, '2026-12-05');
    },
    shows: {
      label: 'Left to spend',
      figure: '₹25,000',
      rows: [
        ['Income', '₹50,000'],
        ['Carried over', '+₹5,000'],
        ['Spent', '−₹30,000'],
        ['Saved', '₹0'],
        ['Left to spend', '₹25,000'],
        ['Likely spent by 31 Dec', 'about ₹62,000'],
      ],
      inHand: '₹25,000',
    },
  },
  {
    name: 'A shortfall carried over',
    today: '2026-12-15',
    setup: async ({ inc, exp }: Helpers) => {
      await inc(30000, '2026-11-01');
      await exp(34000, '2026-11-05');
      await inc(50000, '2026-12-01');
      await exp(30000, '2026-12-05');
    },
    shows: {
      label: 'Left to spend',
      figure: '₹16,000',
      rows: [
        ['Income', '₹50,000'],
        ['Carried over', '−₹4,000'],
        ['Spent', '−₹30,000'],
        ['Saved', '₹0'],
        ['Left to spend', '₹16,000'],
        ['Likely spent by 31 Dec', 'about ₹62,000'],
      ],
      inHand: '₹16,000',
    },
  },
  {
    name: 'Spent more than came in',
    today: '2026-12-15',
    setup: async ({ inc, exp }: Helpers) => {
      await inc(30000, '2026-12-01');
      await exp(36000, '2026-12-05');
    },
    shows: {
      label: 'Overspent by',
      figure: '₹6,000',
      rows: [
        ['Income', '₹30,000'],
        ['Spent', '−₹36,000'],
        ['Saved', '₹0'],
        ['Left to spend', '−₹6,000'],
        ['Likely spent by 31 Dec', 'about ₹74,400'],
      ],
      inHand: '−₹6,000',
    },
  },
  {
    name: 'Saved more than the month had',
    today: '2026-12-15',
    setup: async ({ inc, exp, save }: Helpers) => {
      await inc(30000, '2026-12-01');
      await exp(25000, '2026-12-05');
      await save(10000, '2026-12-06');
    },
    shows: {
      label: 'Short by',
      figure: '₹5,000',
      rows: [
        ['Income', '₹30,000'],
        ['Spent', '−₹25,000'],
        ['Saved', '−₹10,000'],
        ['Left to spend', '−₹5,000'],
        ['Likely spent by 31 Dec', 'about ₹51,700'],
      ],
      inHand: '−₹5,000',
    },
  },
  {
    name: 'Saved money you had before Yume',
    today: '2026-12-15',
    opening: 100000,
    setup: async ({ inc, exp, save }: Helpers) => {
      await inc(30000, '2026-12-01');
      await exp(25000, '2026-12-05');
      await save(10000, '2026-12-06');
    },
    shows: {
      label: 'Left to spend',
      figure: '₹0',
      rows: [
        ['Income', '₹30,000'],
        ['Spent', '−₹25,000'],
        ['Saved', '−₹10,000'],
        ['Covered by money you had before', '+₹5,000'],
        ['Left to spend', '₹0'],
        ['Likely spent by 31 Dec', 'about ₹51,700'],
      ],
      inHand: '₹95,000',
    },
  },
  {
    name: 'An entry dated later this month',
    today: '2026-12-15',
    setup: async ({ inc, exp }: Helpers) => {
      await inc(50000, '2026-12-01');
      await exp(10000, '2026-12-05');
      await exp(4000, '2026-12-25');
    },
    shows: {
      label: 'Left after bills',
      figure: '₹36,000',
      rows: [
        ['Income', '₹50,000'],
        ['Spent', '−₹10,000'],
        ['Saved', '₹0'],
        ['Left to spend', '₹40,000'],
        ['Still to pay', '−₹4,000'],
        ['Left after bills', '₹36,000'],
        ['Likely spent by 31 Dec', 'about ₹24,700'],
      ],
      inHand: '₹40,000',
    },
  },
  {
    name: 'Income and savings dated later this month',
    today: '2026-12-15',
    setup: async ({ inc, exp, save }: Helpers) => {
      await inc(50000, '2026-12-01');
      await exp(10000, '2026-12-05');
      await inc(7000, '2026-12-28');
      await save(3000, '2026-12-28');
    },
    shows: {
      label: 'Left to spend',
      figure: '₹37,000',
      rows: [
        ['Income', '₹50,000'],
        ['Spent', '−₹10,000'],
        ['Saved', '₹0'],
        ['Going to savings this month', '−₹3,000'],
        ['Left to spend', '₹37,000'],
        ['Coming in later, not counted', '+₹7,000'],
        ['Likely spent by 31 Dec', 'about ₹20,700'],
      ],
      inHand: '₹40,000',
    },
  },
  {
    name: 'Next month’s salary entered early',
    today: '2026-12-31',
    setup: async ({ inc, exp }: Helpers) => {
      await inc(50000, '2026-12-01');
      await exp(30000, '2026-12-05');
      await inc(60000, '2027-01-01');
    },
    shows: {
      label: 'Left to spend',
      figure: '₹20,000',
      rows: [
        ['Income', '₹50,000'],
        ['Spent', '−₹30,000'],
        ['Saved', '₹0'],
        ['Left to spend', '₹20,000'],
        ['Likely spent by 31 Dec', 'about ₹30,000'],
      ],
      inHand: '₹20,000',
    },
  },
  {
    name: 'Salary typed in and also repeating',
    today: '2026-12-15',
    setup: async ({ inc, repeatSalary, runRepeats }: Helpers) => {
      await inc(50000, '2026-12-01');
      await repeatSalary(50000, '2026-12-01');
      await runRepeats();
    },
    shows: {
      label: 'Left to spend',
      figure: '₹50,000',
      rows: [
        ['Income', '₹50,000'],
        ['Spent', '₹0'],
        ['Saved', '₹0'],
        ['Left to spend', '₹50,000'],
        ['Likely spent by 31 Dec', 'about ₹0'],
      ],
      inHand: '₹50,000',
    },
  },
  {
    name: 'First day of the month',
    today: '2026-12-01',
    setup: async ({ inc, exp }: Helpers) => {
      await inc(40000, '2026-11-01');
      await exp(35000, '2026-11-05');
      await exp(200, '2026-12-01');
    },
    shows: {
      label: 'Left to spend',
      figure: '₹4,800',
      rows: [
        ['Income', '₹0'],
        ['Carried over', '+₹5,000'],
        ['Spent', '−₹200'],
        ['Saved', '₹0'],
        ['Left to spend', '₹4,800'],
      ],
      inHand: '₹4,800',
    },
  },
  {
    name: 'Last day of the month',
    today: '2026-12-31',
    setup: async ({ inc, exp }: Helpers) => {
      await inc(50000, '2026-12-01');
      await exp(30040, '2026-12-05');
    },
    shows: {
      label: 'Left to spend',
      figure: '₹19,960',
      rows: [
        ['Income', '₹50,000'],
        ['Spent', '−₹30,040'],
        ['Saved', '₹0'],
        ['Left to spend', '₹19,960'],
        ['Likely spent by 31 Dec', 'about ₹30,040'],
      ],
      inHand: '₹19,960',
    },
  },
  {
    name: 'A past month',
    today: '2027-01-05',
    back: true,
    setup: async ({ inc, exp, take, potHas }: Helpers) => {
      await potHas(100000);
      await inc(30000, '2026-12-01');
      await exp(32000, '2026-12-05');
      await take(5000, '2026-12-08');
      await inc(30000, '2027-01-01');
    },
    shows: {
      label: 'Left to spend',
      figure: '₹3,000',
      rows: [
        ['Income', '₹30,000'],
        ['Spent', '−₹32,000'],
        ['Taken from savings', '+₹5,000'],
        ['Left to spend', '₹3,000'],
      ],
      inHand: '₹33,000',
    },
  },
  {
    name: 'Amounts hidden',
    today: '2026-12-15',
    hide: true,
    setup: async ({ inc, exp, save, take, potHas }: Helpers) => {
      await potHas(100000);
      await inc(30000, '2026-12-01');
      await exp(32000, '2026-12-05');
      await save(4000, '2026-12-06');
      await take(10000, '2026-12-08');
    },
    shows: {
      label: 'Left to spend',
      figure: '₹4,000',
      rows: [
        ['Spent', '−₹32,000'],
        ['Saved', '−₹••••'],
        ['Left to spend', '₹4,000'],
        ['Likely spent by 31 Dec', 'about ₹66,100'],
      ],
      inHand: '₹4,000',
    },
  },
  {
    name: 'Amounts with paise',
    today: '2026-12-15',
    setup: async ({ inc, exp, save }: Helpers) => {
      await inc(50000.6, '2026-12-01');
      await exp(30000.4, '2026-12-05');
      await save(100.5, '2026-12-06');
    },
    shows: {
      label: 'Left to spend',
      figure: '₹19,900',
      rows: [
        ['Income', '₹50,001'],
        ['Spent', '−₹30,000'],
        ['Saved', '−₹101'],
        ['Left to spend', '₹19,900'],
        ['Likely spent by 31 Dec', 'about ₹62,000'],
      ],
      inHand: '₹19,900',
    },
  },
];

/** Only the date is pretended; timers run as usual, so reads and effects settle. */
const onlyDate = (today: string) =>
  jest.useFakeTimers({
    now: new Date(`${today}T12:00:00`),
    doNotFake: [
      'hrtime',
      'nextTick',
      'performance',
      'queueMicrotask',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'requestIdleCallback',
      'cancelIdleCallback',
      'setImmediate',
      'clearImmediate',
      'setInterval',
      'clearInterval',
      'setTimeout',
      'clearTimeout',
    ],
  });

const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
  });

let mounted: ReactTestRenderer | null = null;
afterEach(() => {
  if (mounted) act(() => mounted!.unmount());
  mounted = null;
  jest.useRealTimers();
});

it.each(SCENARIOS)('$name', async ({ today, opening = 0, hide = false, back, setup, shows }) => {
  onlyDate(today);
  mockHideAmounts = hide;
  mockDb = createRealDataTestDb();
  await mockDb.execAsync(CREATE_TABLES_SQL);
  resetSettingsCache();
  clearReadCache();
  await setDefaultCurrency('INR');
  await setUserName('Tester');
  await setHasOnboarded(true);
  await setup(await helpers(today, opening));
  clearReadCache();

  await act(async () => {
    mounted = create(
      <UndoToastProvider>
        <HomeScreen />
      </UndoToastProvider>
    );
  });
  await settle();
  await settle();
  const tree = mounted!;
  const figure = () => tree.root.findByType(HeroFigure).props;
  if (back) {
    await act(async () => figure().onStep(-1));
    await settle();
    await settle();
  }
  if (figure().hasSum) await act(async () => figure().onToggleSum());
  await settle();

  const { label, amountMinor } = figure();
  expect({
    label,
    figure: amountMinor == null ? '—' : formatMoneyDisplay(amountMinor),
    rows: tree.root.findAllByType(WorkingRow).map((row) => [row.props.label, row.props.value]),
  }).toEqual({ label: shows.label, figure: shows.figure, rows: shows.rows });
  const said = tree.root.findAllByType(Text).map((t) => [t.props.children].flat(5).join(''));
  expect(said).toContain(`${shows.inHand} in everyday accounts`);
});
