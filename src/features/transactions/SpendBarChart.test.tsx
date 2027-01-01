/**
 * The Activity chart: the tapped day's amount shows over its bar, days of the neighbouring month are placeholders without
 * a caption, and the average is a dashed line named under the chart. All figures are made up.
 */
import { Text, StyleSheet } from 'react-native';
import { create, act, ReactTestRenderer } from 'react-test-renderer';

jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('@/lib/money', () => ({
  ...jest.requireActual('@/lib/money'),
  formatMoney: (minor: number) => `₹${minor / 100}`,
}));

import { theme } from '@/constants/theme';
import { capsules } from '@/test-support/capsules';
import { SpendBarChart } from './SpendBarChart';
import { buildWeekSpendBars } from './spendChart';
import type { Transaction } from '@/types';

const expense = (date: string, amountMinor: number) =>
  ({ id: date, type: 'expense', date, amountMinor, categoryId: null, isRefund: false }) as Transaction;

// 1 Oct 2026 is a Thursday: the first week is Thu–Sat, with 27–30 Sep before it.
const bars = buildWeekSpendBars(
  [expense('2026-10-01', 13_484_00), expense('2026-10-02', 175_00)],
  { start: '2026-10-01', end: '2026-10-03' },
  '2026-10-02'
);

const texts = (r: ReactTestRenderer) =>
  r.root.findAllByType(Text).map((t) => [t.props.children].flat(Infinity).join(''));

function chart(selectedKey: string | null, onPressDay = jest.fn()) {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(<SpendBarChart bars={bars} onPressDay={onPressDay} selectedKey={selectedKey} />);
  });
  return { r, onPressDay };
}

describe('SpendBarChart week', () => {
  it('shows every day’s amount in short, and the tapped day’s exact one', () => {
    const none = texts(chart(null).r);
    expect(none).toEqual(expect.arrayContaining(['₹13k', '₹175']));
    expect(none).not.toContain('₹13484');
    expect(texts(chart('2026-10-01').r)).toContain('₹13484');
  });

  it('leaves the room to the tapped day’s amount alone', () => {
    const all = texts(chart('2026-10-02').r);
    expect(all).toContain('₹175');
    expect(all.filter((t) => t.startsWith('₹'))).toHaveLength(1);
  });

  it('does not caption the dimmed days from the neighbouring month; the period row names the dates', () => {
    const note = texts(chart(null).r).filter((t) => t.startsWith('27–'));
    expect(note).toHaveLength(0);
  });

  it('reads a bar aloud with its amount formatted as money, not a raw number', () => {
    const { r } = chart(null);
    const labels = r.root
      .findAll((n) => n.props.accessibilityRole === 'button' && !!n.props.onPress)
      .map((n) => n.props.accessibilityLabel as string);
    expect(labels[0]).toMatch(/, spent ₹13484$/);
    expect(labels[1]).toMatch(/, spent ₹175$/);
  });

  it('still reports a tap on a real day, and ignores the placeholder days', () => {
    const { r, onPressDay } = chart(null);
    const buttons = r.root.findAll((n) => n.props.accessibilityRole === 'button' && !!n.props.onPress);
    expect(buttons).toHaveLength(2);
    act(() => buttons[0].props.onPress());
    expect(onPressDay).toHaveBeenCalledWith('2026-10-01');
  });
});

describe('large text', () => {
  const flat = (n: { props: { style?: unknown } }) =>
    StyleSheet.flatten(n.props.style as never) as Record<string, number>;
  const metrics = (fontScale: number) => {
    const spy = jest
      .spyOn(require('react-native'), 'useWindowDimensions')
      .mockReturnValue({ width: 360, height: 800, scale: 2, fontScale });
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(<SpendBarChart bars={bars} onPressDay={jest.fn()} />);
    });
    const row = tree.root.findAll(
      (n) => n.props.style && flat(n)?.flexDirection != null && flat(n).height > 0
    )[0];
    const label = tree.root.findAllByType(Text).find((t) => t.props.style && flat(t).minHeight != null)!;
    const out = { row: flat(row).height, line: flat(label).lineHeight };
    spy.mockRestore();
    return out;
  };

  it('grows the row and the day labels with the text size, so nothing is clipped', () => {
    const normal = metrics(1);
    const large = metrics(2);
    expect(large.row).toBeGreaterThan(normal.row);
    expect(large.line).toBeGreaterThan(normal.line);
  });

  it('stops growing at the supported text scale', () => {
    expect(metrics(4)).toEqual(metrics(2));
  });
});

describe('SpendBarChart calm chart', () => {
  const render = (selectedKey: string | null, averageMinor: number | null = null) => {
    let r!: ReactTestRenderer;
    act(() => {
      r = create(
        <SpendBarChart
          bars={bars}
          onPressDay={jest.fn()}
          selectedKey={selectedKey}
          dates
          averageMinor={averageMinor}
        />
      );
    });
    return r;
  };

  it('puts the date under the weekday, and no amount over a day with nothing spent', () => {
    const none = texts(render(null));
    expect(none).toEqual(expect.arrayContaining(['1', '2', '3']));
    expect(none).not.toContain('₹0');
  });

  it('draws the average as a dashed line named under the chart, and nothing without one', () => {
    const lines = (r: ReactTestRenderer) => r.root.findAllByProps({ testID: 'bars-average' }).length;
    const shown = render(null, 5000);
    expect(lines(shown)).toBeGreaterThan(0);
    expect(texts(shown)).toContain('Average ₹50 a day');
    const none = render(null, null);
    expect(lines(none)).toBe(0);
    expect(texts(none).some((t) => t.startsWith('Average'))).toBe(false);
  });

  it('fills each capsule by its share of the biggest one, the picked one in coral, today while none is picked', () => {
    const of = (selectedKey: string | null) =>
      capsules(render(selectedKey).root).filter((bar) => bar.filled > 0);
    const [first, second] = of('2026-10-01');
    expect(first).toEqual({ filled: 64, height: 64, colour: theme.colors.coral });
    expect(second.filled).toBeCloseTo(14 + (175 / 13_484) * (64 - 14));
    expect(second.colour).toBe(theme.colors.data);
    // Today is the 2nd.
    expect(of(null).map((bar) => bar.colour)).toEqual([theme.colors.data, theme.colors.coral]);
  });

  it('names its bars by day or by week when read aloud, never by their keys', () => {
    const labels = (dates: boolean) => {
      let r!: ReactTestRenderer;
      act(() => {
        r = create(
          <SpendBarChart
            bars={[{ key: '2026-10-04', label: dates ? 'S' : '4–10', totalMinor: 50_000, isCurrent: false }]}
            onPressDay={jest.fn()}
            dates={dates}
          />
        );
      });
      return r.root.findAll((n) => n.props.accessibilityRole === 'button')[0].props.accessibilityLabel;
    };
    expect(labels(true)).toMatch(/^Sun,? 4 Oct, spent ₹500$/);
    expect(labels(false)).toBe('4–10 October, spent ₹500');
  });

  it('says a week, not a day, when the bars are weeks', () => {
    let r!: ReactTestRenderer;
    act(() => {
      r = create(<SpendBarChart bars={bars} onPressDay={jest.fn()} averageMinor={5000} />);
    });
    expect(texts(r)).toContain('Average ₹50 a week');
  });

  it('draws the picked amount outside the capsule, which clips what is inside it to its own width and height', () => {
    const r = render('2026-10-01');
    const amount = r.root.findAllByType(Text).find((t) => [t.props.children].flat().join('') === '₹13484')!;
    for (let node = amount.parent; node; node = node.parent) {
      expect(StyleSheet.flatten(node.props.style)?.overflow).not.toBe('hidden');
    }
    act(() => r.unmount());
  });

  it('hides the amount over the picked bar and the placeholder days from a screen reader, labels and all', () => {
    const r = render('2026-10-01');
    for (const text of ['₹13484', '30', '3']) {
      let node = r.root.findAllByType(Text).find((t) => [t.props.children].flat().join('') === text)!.parent;
      while (node && node.props.importantForAccessibility !== 'no-hide-descendants') node = node.parent;
      expect(node).not.toBeNull();
    }
    act(() => r.unmount());
  });

  it('keeps the average’s name whichever bar is picked: under the chart nothing is drawn over it', () => {
    for (const key of ['2026-10-01', '2026-10-02', null])
      expect(texts(render(key, 5000))).toContain('Average ₹50 a day');
  });
});
