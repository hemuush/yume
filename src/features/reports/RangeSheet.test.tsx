/**
 * Reports' range sheet: first tap is the start, second the end (swapped if backwards), a quick pick fills
 * both, a finished range restarts on the next tap, and days after today can't be picked.
 */
import { create, act, ReactTestRenderer } from 'react-test-renderer';
import { StyleSheet, Text, View } from 'react-native';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/components/ModalSheet', () => ({
  ModalSheet: ({ visible, children, footer }: { visible: boolean; children: any; footer?: any }) =>
    visible ? (
      <>
        {children}
        {footer}
      </>
    ) : null,
}));

import { theme } from '@/constants/theme';
import { RangeSheet, rangeQuickPicks } from './RangeSheet';
import { addDaysToIsoDate } from '@/lib/date';

// Mid-month, so the days before and after today are both on the calendar. Only Date is pinned.
const today = '2026-09-15';
const month = '2026-09';
beforeAll(() =>
  jest.useFakeTimers({
    now: new Date(2026, 8, 15, 9, 0, 0),
    doNotFake: [
      'setTimeout',
      'clearTimeout',
      'setInterval',
      'clearInterval',
      'setImmediate',
      'clearImmediate',
    ],
  })
);
afterAll(() => jest.useRealTimers());

async function render(onApply = jest.fn()) {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      <RangeSheet
        visible
        initial={{ start: `${month}-01`, end: today }}
        onClose={jest.fn()}
        onApply={onApply}
      />
    );
  });
  return tree;
}
const day = (tree: ReactTestRenderer, iso: string) =>
  tree.root.find((n) => n.props.testID === `range-day-${iso}` && typeof n.props.onPress === 'function');
const show = (tree: ReactTestRenderer) =>
  tree.root.find((n) => typeof n.props.title === 'string' && n.props.onPress);
const texts = (tree: ReactTestRenderer) =>
  tree.root.findAllByType(Text).map((t) => [t.props.children].flat().join(''));

describe('RangeSheet', () => {
  it('draws the picked ends as round days on the sky, with nothing around them', async () => {
    const tree = await render();
    const circle = StyleSheet.flatten(day(tree, today).findAllByType(View)[1].props.style);
    expect(circle.backgroundColor).toBe(theme.colors.picked);
    expect(circle.borderWidth).toBeUndefined();
    expect(circle.borderRadius).toBe(theme.radius.pill);
    act(() => tree.unmount());
  });

  it('explains the next selection before the calendar and updates after choosing a start', async () => {
    const tree = await render();
    try {
      expect(texts(tree)).toContain('Choose a start day, then an end day.');
      expect(day(tree, today).props.accessibilityHint).toBe('Sets the start of a new range');
      act(() => day(tree, today).props.onPress());
      expect(texts(tree).some((t) => t.startsWith('Start: ') && t.endsWith('Choose an end day.'))).toBe(true);
      expect(day(tree, today).props.accessibilityHint).toBe('Sets the end of the range');
      expect(show(tree).props.disabled).toBe(true);
      act(() => day(tree, today).props.onPress());
      expect(show(tree).props.disabled).toBe(false);
    } finally {
      act(() => tree.unmount());
    }
  });
  it('builds a range from two taps, swapping a backwards pair', async () => {
    const onApply = jest.fn();
    const tree = await render(onApply);
    const first = `${month}-01`;
    // The range shown is finished, so this tap starts a new one…
    act(() => day(tree, today).props.onPress());
    expect(show(tree).props.disabled).toBe(true);
    // …and this earlier one becomes the start.
    act(() => day(tree, first).props.onPress());
    act(() => show(tree).props.onPress());
    expect(onApply).toHaveBeenCalledWith({ start: first, end: today });
  });

  it('fills both ends from a quick pick', async () => {
    const onApply = jest.fn();
    const tree = await render(onApply);
    const pick = tree.root
      .findAll(
        (n) =>
          typeof n.props.onPress === 'function' &&
          n.findAllByType(Text).some((t) => t.props.children === 'Last 30 days')
      )
      .at(-1)!;
    act(() => pick.props.onPress());
    act(() => show(tree).props.onPress());
    expect(onApply).toHaveBeenCalledWith({ start: addDaysToIsoDate(today, -29), end: today });
  });

  it('doesn’t let a day after today be picked', async () => {
    const tree = await render();
    expect(day(tree, today).props.disabled).toBe(false);
    expect(day(tree, addDaysToIsoDate(today, 1)).props.disabled).toBe(true);
  });
});

describe('rangeQuickPicks', () => {
  it('offers the last 30 days, the last 3 full months, and this and last financial year', () => {
    expect(rangeQuickPicks('2026-09-26')).toEqual([
      { label: 'Last 30 days', range: { start: '2026-08-28', end: '2026-09-26' } },
      { label: 'Last 3 months', range: { start: '2026-06-01', end: '2026-08-31' } },
      { label: 'FY 2026–27', range: { start: '2026-04-01', end: '2027-03-31' } },
      { label: 'FY 2025–26', range: { start: '2025-04-01', end: '2026-03-31' } },
    ]);
    expect(rangeQuickPicks('2026-02-10')[2].label).toBe('FY 2025–26');
  });
});
