import { create, act, ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';

jest.setTimeout(30000);
jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 24, left: 0, right: 0 }),
}));
jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, [cb]),
}));
jest.mock('@/features/home/DailyGoalSheet', () => ({
  DailyGoalSheet: ({ visible }: { visible: boolean }) =>
    visible ? require('react').createElement(require('react-native').Text, null, 'goal sheet open') : null,
}));
jest.mock('@/components/AmountField', () => ({
  AmountField: () => null,
  AmountPadDock: ({ children }: { children: (props: unknown) => React.ReactNode }) =>
    children({ onScroll: jest.fn(), ref: { current: null } }),
}));
jest.mock('@/features/garden/GardenPlant', () => ({ GardenPlant: () => null }));
let mockHidden = false;
let mockGoal: number | null = 50000;
let mockSpent = 11500;
let mockStreak = 1;
jest.mock('@/theme/PrivacyContext', () => ({ usePrivacy: () => ({ hideAmounts: mockHidden }) }));
jest.mock('@/db/settings', () => ({
  ...jest.requireActual('@/db/settings'),
  getDailySpendingGoal: async () => mockGoal,
  getDefaultCurrency: async () => 'INR',
}));
jest.mock('@/db/reports', () => ({
  getDailyGoalStreakSeries: async () => [
    { date: require('@/lib/date').toLocalIsoDate(new Date()), streakDays: mockStreak, tracked: true },
  ],
  getTodaySpend: jest.fn(async () => mockSpent),
}));
import GardenScreen from '../../../app/garden';
import { getTodaySpend } from '@/db/reports';
const texts = (tree: ReactTestRenderer) =>
  tree.root.findAllByType(Text).map((n) => [n.props.children].flat(Infinity).join(''));
async function render() {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<GardenScreen />);
  });
  return tree;
}
beforeEach(() => {
  mockHidden = false;
  mockGoal = 50000;
  mockSpent = 11500;
  mockStreak = 1;
  jest.clearAllMocks();
});
beforeAll(async () => {
  const tree = await render();
  act(() => tree.unmount());
}, 180000);
it.each([
  [11500, '₹385 left today'],
  [60000, '₹100 over today’s goal'],
  [50000, '₹0 left today'],
])('shows remaining or exceeded allowance for %s', async (spent, label) => {
  mockSpent = spent as number;
  const tree = await render();
  expect(texts(tree)).toContain(label);
  expect(texts(tree)).not.toContain('Sensitive spending isn’t counted here.');
  expect(
    tree.root.findAll((n) => n.props.accessibilityLabel === 'Change daily goal' && n.props.onPress).length
  ).toBeGreaterThan(0);
  act(() => tree.unmount());
});
it('says a day over the goal ends the streak, not that today can still be saved', async () => {
  mockSpent = 60000;
  mockStreak = 0;
  const tree = await render();
  expect(texts(tree).some((t) => t.includes('Over today’s goal. A new streak can start tomorrow.'))).toBe(
    true
  );
  act(() => tree.unmount());
});
it('opens the goal sheet from Edit goal instead of leaving for Settings', async () => {
  const tree = await render();
  expect(texts(tree)).not.toContain('goal sheet open');
  await act(async () => {
    tree.root.findByProps({ accessibilityLabel: 'Change daily goal' }).props.onPress();
  });
  expect(texts(tree)).toContain('goal sheet open');
});
it('shows the allowance with sensitive spending excluded', async () => {
  mockHidden = true;
  const tree = await render();
  expect(texts(tree)).toContain('₹385 left today');
  expect(texts(tree)).toContain('Sensitive spending isn’t counted here.');
  expect(getTodaySpend).toHaveBeenCalledWith(expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), true);
  act(() => tree.unmount());
});
it('keeps first-run setup and skips the allowance query without a daily goal', async () => {
  mockGoal = null;
  const tree = await render();
  expect(texts(tree)).toContain('Set a daily goal to start');
  expect(getTodaySpend).not.toHaveBeenCalled();
  act(() => tree.unmount());
});
