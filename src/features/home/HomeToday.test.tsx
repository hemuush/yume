/** Home's Today: today against the daily goal, or against what the month allows. All figures are made up. */
import { Text } from 'react-native';
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { HomeToday } from './HomeToday';
import { AllowanceTile } from './AllowanceTile';

beforeAll(() => {
  // 22 October: nine days left after today.
  jest.useFakeTimers({
    now: new Date(2026, 9, 22, 12),
    doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'clearTimeout', 'queueMicrotask', 'performance'],
  });
});
afterAll(() => jest.useRealTimers());
jest.mock('@expo/vector-icons/Feather', () => () => null);
jest.mock('@/components/MaterialCommunityIcons', () => () => null);
jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('@/lib/haptics', () => ({ haptics: { tap: jest.fn(), warn: jest.fn() } }));
jest.mock('@/theme/PrivacyContext', () => ({
  usePrivacy: () => ({ hideAmounts: false, toggleHideAmounts: jest.fn() }),
}));

const MONEY = {
  incomeMinor: 19_605_600,
  spentMinor: 9_576_200,
  savingsMinor: 9_950_000,
  surplusMinor: 79_400,
  carryMinor: 0,
  dueMinor: 0,
};

const texts = (r: ReactTestRenderer) =>
  r.root.findAllByType(Text).map((t) =>
    [t.props.children]
      .flat(Infinity)
      .filter((c) => typeof c === 'string')
      .join('')
  );

function render(over: Partial<React.ComponentProps<typeof HomeToday>> = {}) {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(
      <HomeToday
        money={MONEY}
        todaySpentMinor={204_500}
        everydaySpentMinor={12_500}
        goalMinor={500_000}
        streakDays={2}
        onEditGoal={jest.fn()}
        onOpenGarden={jest.fn()}
        {...over}
      />
    );
  });
  return r;
}

// A common phone at the normal text size, unless a test says otherwise.
const screen = (fontScale = 1) =>
  jest
    .spyOn(require('react-native'), 'useWindowDimensions')
    .mockReturnValue({ width: 392, height: 900, scale: 3, fontScale });
beforeEach(() => {
  screen();
});
afterEach(() => jest.restoreAllMocks());

it('sets everything spent today against the daily goal, with the garden a tap away', () => {
  const onOpenGarden = jest.fn();
  const r = render({ onOpenGarden });
  expect(texts(r)).toEqual(
    expect.arrayContaining(['Today', '₹2,955 left today', '₹2,045 spent of ₹5,000 goal'])
  );
  // One way to the garden on this block: the pill on the tile, which names it.
  const links = r.root.findAll(
    (n) =>
      String(n.props.accessibilityLabel).startsWith('Suu’s garden') && typeof n.props.onPress === 'function'
  );
  expect(texts(r).join('|')).toContain('Garden');
  expect(texts(r)).not.toContain('Suu’s garden');
  act(() => links[0].props.onPress());
  expect(onOpenGarden).toHaveBeenCalledTimes(1);
});

it('with no goal, sets today’s everyday spending against what the month allows', () => {
  const onEditGoal = jest.fn();
  const r = render({ goalMinor: null, streakDays: null, onEditGoal });
  expect(texts(r)).toContain('₹125 spent · set a daily goal');
  expect(r.root.findAllByType(AllowanceTile)).toHaveLength(0);
  const row = r.root.find(
    (n) =>
      String(n.props.accessibilityLabel).endsWith('Set a daily goal') && typeof n.props.onPress === 'function'
  );
  act(() => row.props.onPress());
  // ₹794 free over nine days.
  expect(onEditGoal).toHaveBeenCalledWith(8_822);
});

it('at large text keeps the allowance on its own lines', () => {
  screen(1.5);
  const r = render({ goalMinor: null, streakDays: null });
  expect(r.root.findAllByType(AllowanceTile)).toHaveLength(1);
});
