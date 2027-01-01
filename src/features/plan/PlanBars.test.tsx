/**
 * Plan's progress bars are the shared GrowFill, as on Budgets, Goals and Loans: a bar shows its value at once, and
 * after something changes (an expense added, an EMI paid) it glides from what it showed to the new value.
 */
import { I18nManager, StyleSheet } from 'react-native';
import { act, create, type ReactTestInstance } from 'react-test-renderer';
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

const mockTiming = jest.fn((target: number) => target);
jest.mock('react-native-reanimated', () => ({
  ...require('@/test-support/reanimatedMock').createReanimatedMock(),
  withTiming: (target: number) => mockTiming(target),
}));
jest.mock('@/components/MaterialCommunityIcons', () => () => null);
jest.mock('@expo/vector-icons/Feather', () => () => null);

import { PlanMoneyRow } from './PlanMoneyRow';

beforeEach(() => mockTiming.mockClear());

/** The nearest box around a fill. */
function track(fill: ReactTestInstance): ReactTestInstance {
  let box = fill.parent!;
  while (typeof box.type !== 'string') box = box.parent!;
  return box;
}

const row = (progress: number, animKey: string) => (
  <PlanMoneyRow
    icon={null}
    title="Food"
    value="₹100"
    progress={{ pct: progress, color: '#123456', animKey }}
    accessibilityLabel="Food"
    onPress={jest.fn()}
  />
);

// The fill is as long as its track and slides in from the leading edge, so its round end is never squashed: what is not
// filled yet lies outside the track, which clips it.
it.each([
  [-1, 100],
  [40, 60],
  [120, 0],
])('fills a bar at %i percent to its end, never less than none or past the track', (pct, outside) => {
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(row(pct, 'plan:test:scale:' + pct));
  });
  const fill = tree.root.find(
    (node) =>
      String(node.type) === 'View' && StyleSheet.flatten(node.props.style)?.backgroundColor === '#123456'
  );
  expect(StyleSheet.flatten(fill.props.style)).toMatchObject({
    width: '100%',
    transform: [{ translateX: `${outside === 0 ? 0 : I18nManager.isRTL ? outside : -outside}%` }],
  });
  expect(StyleSheet.flatten(track(fill).props.style).overflow).toBe('hidden');
  act(() => tree.unmount());
});

it('shows a bar at its value on first showing, and glides to a new value after a real change', () => {
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(row(40, 'plan:test:glide'));
  });
  expect(mockTiming).not.toHaveBeenCalled();
  act(() => tree.update(row(40, 'plan:test:glide')));
  expect(mockTiming).not.toHaveBeenCalled();
  act(() => tree.update(row(65, 'plan:test:glide')));
  expect(mockTiming).toHaveBeenCalledTimes(1);
  expect(mockTiming).toHaveBeenCalledWith(65);
  act(() => tree.unmount());
});

it('keeps a bar from a screen visit ago: coming back to a changed value glides from what it showed', () => {
  let first!: ReturnType<typeof create>;
  act(() => {
    first = create(row(30, 'plan:test:revisit'));
  });
  act(() => first.unmount());
  let back!: ReturnType<typeof create>;
  act(() => {
    back = create(row(55, 'plan:test:revisit'));
  });
  expect(mockTiming).toHaveBeenCalledWith(55);
  act(() => back.unmount());
});

it('draws no progress bar on Plan as a plain view with a percent width', () => {
  const dir = __dirname;
  const plain = readdirSync(dir)
    .filter((f) => /\.tsx$/.test(f) && !/\.test\./.test(f))
    .filter((f) => /width:\s*`\$\{[^}]*\}%`/.test(readFileSync(join(dir, f), 'utf8')));
  expect(plain).toEqual([]);
});
