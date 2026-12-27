import { create, act, ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';
import { GardenMonthCard } from './GardenMonthCard';
import { buildGardenMonth, gardenWeeks } from './gardenMonth';
import { GardenPlant } from './GardenPlant';

const point = (date: string, streakDays: number, tracked = true) => ({ date, streakDays, tracked });

describe('GardenMonthCard', () => {
  it('names the month, counts the kept days and labels each day for a screen reader', () => {
    const month = buildGardenMonth(
      [point('2026-10-01', 0, false), point('2026-10-02', 1), point('2026-10-03', 0), point('2026-10-04', 1)],
      '2026-10-04'
    );
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(<GardenMonthCard month={month} today="2026-10-04" />);
    });
    const shown = tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));
    expect(shown).toContain('2 of 3 kept');
    expect(shown.some((t) => t.startsWith('October'))).toBe(true);
    const label = (day: number) =>
      tree.root.find(
        (n) =>
          typeof n.type === 'string' &&
          typeof n.props.accessibilityLabel === 'string' &&
          new RegExp(`^${day}[:,]`).test(n.props.accessibilityLabel)
      ).props.accessibilityLabel;
    expect(label(2)).toBe('2: kept under the goal');
    expect(label(3)).toBe('3: over the goal');
    expect(label(4)).toBe('4, today: kept under the goal');
    expect(label(1)).toBe('1: not tracked yet');
    expect(label(31)).toBe('31: still to come');
    act(() => tree.unmount());
  });

  it('starts its weeks on Sunday, with each day under its own weekday', () => {
    // 4 October 2026 is a Sunday.
    const month = buildGardenMonth([], '2026-10-04');
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(<GardenMonthCard month={month} today="2026-10-04" />);
    });
    const shown = tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));
    expect(shown.join(' ')).toContain('S M T W T F S 1 2 3 4');
    expect(gardenWeeks(month)[1][0]?.day).toBe(4);
    act(() => tree.unmount());
  });

  it('fits the seven columns in the card instead of scrolling, and says nothing about today twice', () => {
    const month = buildGardenMonth([point('2026-10-02', 1), point('2026-10-03', 0)], '2026-10-04');
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(<GardenMonthCard month={month} today="2026-10-04" />);
    });
    expect(tree.root.findAll((n) => n.props.horizontal === true)).toHaveLength(0);
    const shown = tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));
    expect(shown.filter((t) => t.includes('can change until the day ends'))).toHaveLength(0);
    expect(shown).toContain('A day over the goal starts again from a seed.');
    expect(shown).not.toContain('✓');
    act(() => tree.unmount());
  });

  it('draws a plant for each tracked day, a seed after a missed one, and none for days still to come', () => {
    const month = buildGardenMonth([point('2026-10-02', 3), point('2026-10-03', 0)], '2026-10-04');
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(<GardenMonthCard month={month} today="2026-10-04" />);
    });
    // Two tracked days (kept, then missed) and today, which has no point yet and so reads as not tracked.
    expect(tree.root.findAllByType(GardenPlant)).toHaveLength(2);
    expect(tree.root.findAllByType(GardenPlant).map((n) => n.props.stage)).toEqual(['sapling', 'seed']);
    act(() => tree.unmount());
  });
});
jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
