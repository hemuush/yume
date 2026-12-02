/**
 * Home's month card: the free-to-use headline with income and carry-over under it, chips for the spent
 * share, today and bills still to pay, the Add buttons, and stepping the period. All figures are made up.
 */
import { Text, StyleSheet, View } from 'react-native';
import { create, act, ReactTestRenderer } from 'react-test-renderer';
// The allowance and the day tick read the date: fix it (22 October, 9 days left) so the figures are steady.
beforeAll(() => {
  jest.useFakeTimers({
    now: new Date(2026, 9, 22, 12),
    doNotFake: [
      'nextTick',
      'setImmediate',
      'clearImmediate',
      'setInterval',
      'clearInterval',
      'setTimeout',
      'clearTimeout',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'queueMicrotask',
      'performance',
      'hrtime',
    ],
  });
});
afterAll(() => jest.useRealTimers());
jest.mock('@expo/vector-icons/Feather', () => () => null);
jest.mock('@expo/vector-icons/MaterialCommunityIcons', () => () => null);

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('@/lib/haptics', () => ({ haptics: { tap: jest.fn() } }));
let mockHideAmounts = false;
jest.mock('@/theme/PrivacyContext', () => ({
  usePrivacy: () => ({ hideAmounts: mockHideAmounts, toggleHideAmounts: jest.fn() }),
}));
jest.mock('@/theme/AccentContext', () => ({
  useAccent: () => ({ dot: '#F0876A', accent: '#A6B4F2', secondary: '#8FE8C8' }),
}));
// Amounts show their value straight away, without counting up.
jest.mock('@/components/CountUpAmount', () => {
  const { Text: T } = require('react-native');
  const { formatMoney } = require('@/lib/money');
  return { CountUpAmount: ({ minor }: { minor: number }) => <T>{formatMoney(minor)}</T> };
});
jest.mock('@/components/LimitMeter', () => ({ LimitMeter: () => null }));

import { ThisMonthHero } from './ThisMonthHero';

const texts = (r: ReactTestRenderer) =>
  r.root.findAllByType(Text).map((t) =>
    [t.props.children]
      .flat(Infinity)
      .filter((c) => typeof c === 'string')
      .join('')
  );
const byLabel = (r: ReactTestRenderer, start: string) =>
  r.root.find(
    (n) =>
      typeof n.props.accessibilityLabel === 'string' &&
      n.props.accessibilityLabel.startsWith(start) &&
      typeof n.props.onPress === 'function'
  );
const headline = (r: ReactTestRenderer) =>
  r.root.find((n) => typeof n.props.onAccessibilityAction === 'function').props.accessibilityLabel;
const disclosure = (r: ReactTestRenderer) =>
  r.root.find((n) => n.props.accessibilityHint === 'How it adds up' && typeof n.props.onPress === 'function');

function hero(over: Partial<React.ComponentProps<typeof ThisMonthHero>> = {}) {
  const today = 'today' in over ? over.today : { spentMinor: 204_500, goalMinor: 500_000 };
  return (
    <ThisMonthHero
      periodKey="month:0"
      direction={0}
      canStepForward={false}
      onStep={jest.fn()}
      incomeMinor={19_605_600}
      spentMinor={9_576_200}
      savingsMinor={9_950_000}
      surplusMinor={79_400}
      dueMinor={0}
      today={today}
      spendingTrend={
        today
          ? {
              daily: [{ date: '2026-10-22', totalMinor: today.spentMinor }],
              today: '2026-10-22',
            }
          : null
      }
      pace={{ projectedMinor: 10_370_000, byLabel: '30 Sept' }}
      {...over}
    />
  );
}

function render(over: Partial<React.ComponentProps<typeof ThisMonthHero>> = {}) {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(hero(over));
  });
  return r;
}

describe('month card', () => {
  it('leads with what is free to use, what is left today, and the entry shortcuts', () => {
    const r = render();
    const all = texts(r);
    expect(all).toEqual(expect.arrayContaining(['Left to spend', '₹794', 'Expense', 'Income', 'Transfer']));
    expect(all).not.toContain('Free');
    expect(headline(r)).toContain('after spending and savings');
    // The month's split lives in the sum, not in chips under the figure.
    expect(all).not.toContain('Bills left');
    expect(all.some((t) => t.endsWith('%'))).toBe(false);
    expect(all).toContain('₹2,955 left of your daily goal');
    expect(all).toContain('How it adds up');
    expect(disclosure(r)).toBe(byLabel(r, 'Left to spend, ₹794'));
    // Left to spend is said once, as the headline.
    expect(all.filter((t) => t === 'Left to spend')).toHaveLength(1);
    expect(all.some((t) => t.startsWith('On pace'))).toBe(false);
  });
  it('shows what went out today under the daily figure, for the current month only', () => {
    // The week chart also says "Today", so look at the daily figure's own spoken label.
    const spoken = (r: ReactTestRenderer) =>
      r.root
        .findAll((n) => typeof n.props.accessibilityLabel === 'string')
        .map((n) => n.props.accessibilityLabel as string)
        .filter((label) => label.includes('a day'));
    const now = render({ todaySpentMinor: 12_500 });
    expect(spoken(now).some((label) => label.includes('Today ₹125 spent'))).toBe(true);
    act(() => now.unmount());
    // An earlier month has no daily pace, so no bar either.
    const past = render({ periodKey: 'month:-1', todaySpentMinor: 12_500 });
    expect(spoken(past).some((label) => label.includes('Today'))).toBe(false);
    act(() => past.unmount());
    const none = render({ todaySpentMinor: null });
    expect(spoken(none).some((label) => label.includes('Today'))).toBe(false);
    act(() => none.unmount());
  });

  it('keeps today’s allowance visible on the last day of the month', () => {
    jest.setSystemTime(new Date(2026, 9, 31, 12));
    const r = render({ surplusMinor: 79_400, todaySpentMinor: 12_500 });
    try {
      expect(texts(r)).toEqual(expect.arrayContaining(['₹794 left today', '₹125 spent']));
      expect(texts(r).some((line) => line.includes('a day'))).toBe(false);
    } finally {
      act(() => r.unmount());
      jest.setSystemTime(new Date(2026, 9, 22, 12));
    }
  });

  it('puts the pace, a spending forecast, under Details', () => {
    const r = render();
    act(() => disclosure(r).props.onPress());
    const all = texts(r);
    expect(all.some((t) => t.startsWith('Likely spent by '))).toBe(true);
    expect(all.some((t) => t.startsWith('about ₹'))).toBe(true);
  });

  it('opens the breakdown when the big figure is tapped', () => {
    const r = render();
    const figure = byLabel(r, 'Left to spend, ₹794');
    expect(figure.props.accessibilityRole).toBe('button');
    expect(texts(r).some((t) => t.startsWith('Likely spent by '))).toBe(false);
    act(() => figure.props.onPress());
    expect(texts(r).some((t) => t.startsWith('Likely spent by '))).toBe(true);
  });

  it('says when more went out than came in', () => {
    const all = texts(
      render({ incomeMinor: 5_000_000, spentMinor: 6_000_000, savingsMinor: 0, surplusMinor: -1_000_000 })
    );
    expect(all).toEqual(expect.arrayContaining(['Overspent by', '₹10,000']));
    expect(all.filter((t) => t.includes('more went out than came in'))).toHaveLength(1);
    expect(all.some((t) => t.endsWith('% spent'))).toBe(false);
  });

  it('steps the period from a screen reader, never past the newest', () => {
    const onStep = jest.fn();
    const r = render({ onStep });
    const figure = r.root.find((n) => typeof n.props.onAccessibilityAction === 'function');
    expect(figure.props.accessibilityActions.map((a: { name: string }) => a.name)).toEqual(['decrement']);
    act(() => figure.props.onAccessibilityAction({ nativeEvent: { actionName: 'decrement' } }));
    act(() => figure.props.onAccessibilityAction({ nativeEvent: { actionName: 'increment' } }));
    expect(onStep.mock.calls).toEqual([[-1]]);
  });
});

describe('month card with bills still to pay', () => {
  // ₹1,00,000 income, ₹10,000 spent, ₹30,000 set aside → ₹60,000 free; ₹20,000 still to pay → ₹40,000 after
  // bills.
  const base = {
    incomeMinor: 10_000_000,
    spentMinor: 1_000_000,
    savingsMinor: 3_000_000,
    surplusMinor: 6_000_000,
    dueMinor: 2_000_000,
  };

  it('takes bills off the headline, and says them in the sum', () => {
    const r = render(base);
    const all = texts(r);
    expect(all).toEqual(expect.arrayContaining(['Left after bills', '₹40,000']));
    expect(all).not.toContain('Left to spend');
    expect(headline(r)).toContain('after spending, savings and bills');
  });
  it('opens the sum from the figure, and closes it again', () => {
    const r = render(base);
    // The sum ends on the headline’s own words; its bills line is the sum’s alone.
    expect(texts(r)).not.toContain('Still to pay');
    act(() => disclosure(r).props.onPress());
    expect(texts(r)).toEqual(
      expect.arrayContaining([
        'Income',
        '₹1,00,000',
        '−₹10,000',
        'Saved',
        '−₹30,000',
        'Left to spend',
        '₹60,000',
      ])
    );
    expect(texts(r)).toEqual(
      expect.arrayContaining(['Still to pay', '−₹20,000', 'Left after bills', '₹40,000'])
    );
    act(() => disclosure(r).props.onPress());
    expect(texts(r)).not.toContain('Still to pay');
  });
  it('never offers the saved slice while savings are hidden', () => {
    mockHideAmounts = true;
    try {
      const r = render({ dueMinor: 2_000_000 });
      expect(r.root.findAll((n) => String(n.props.accessibilityLabel).startsWith('Saved, ')).length).toBe(0);
      act(() => r.unmount());
    } finally {
      mockHideAmounts = false;
    }
  });

  it('says short when the bills are more than what is free', () => {
    const r = render({ ...base, dueMinor: 7_000_000 });
    expect(texts(r)).toEqual(expect.arrayContaining(['Short for bills', '₹10,000']));
    act(() => disclosure(r).props.onPress());
    expect(texts(r)).toContain('−₹70,000');
  });
  it('is the plain Left to spend card when nothing is due', () => {
    const r = render({ ...base, dueMinor: 0 });
    const all = texts(r);
    expect(all).toEqual(expect.arrayContaining(['Left to spend', '₹60,000']));
    expect(headline(r)).toContain('after spending and savings');
    expect(all.some((t) => t.includes('still to pay'))).toBe(false);
  });

  it('hides the set-aside amount in the sum when savings are hidden', () => {
    mockHideAmounts = true;
    try {
      const r = render(base);
      act(() => disclosure(r).props.onPress());
      const all = texts(r).join(' | ');
      expect(all).toContain('Saved');
      expect(all).not.toContain('30,000');
      expect(all).toContain('₹••••');
    } finally {
      mockHideAmounts = false;
    }
  });
});

describe('month card with savings hidden', () => {
  // 10% spent, 60% to savings, 30% free — round numbers so the figures are easy to spot.
  const hidden = {
    incomeMinor: 10_000_000,
    spentMinor: 1_000_000,
    savingsMinor: 6_000_000,
    surplusMinor: 3_000_000,
  };
  const labels = (r: ReactTestRenderer) =>
    r.root
      .findAll((n) => typeof n.props.accessibilityLabel === 'string')
      .map((n) => n.props.accessibilityLabel as string);

  beforeEach(() => {
    mockHideAmounts = true;
  });
  afterEach(() => {
    mockHideAmounts = false;
  });

  it('keeps the free headline, and never says what was saved', () => {
    const r = render(hidden);
    expect(texts(r)).toEqual(expect.arrayContaining(['Left to spend', '₹30,000']));
    act(() => disclosure(r).props.onPress());
    const all = texts(r);
    expect(all).toContain('Spent');
    expect(all.join(' ')).not.toContain('60,000');
  });
  it('never prints or reads out the amount that went to savings', () => {
    const r = render(hidden);
    const everything = [...texts(r), ...labels(r)].join(' | ');
    expect(everything).not.toContain('60,000');
    expect(everything).not.toMatch(/savings|kept/i);
  });

  it('withholds income-based percentages from sight and speech', () => {
    const r = render({ ...hidden, dueMinor: 100_000 });
    expect([...texts(r), ...labels(r)].some((t) => /\d%/.test(t))).toBe(false);
    act(() => r.unmount());
  });
  it('still says when more went out than came in', () => {
    const all = texts(
      render({ incomeMinor: 5_000_000, spentMinor: 6_000_000, savingsMinor: 0, surplusMinor: -1_000_000 })
    );
    expect(all).toContain('Overspent by');
  });
});

describe('month card with no income', () => {
  it('keeps the month line even before any income is recorded, with no pace to hold it to', () => {
    const { MonthLine } = require('./MonthLine');
    const r = render({ incomeMinor: 0, spentMinor: 0, savingsMinor: 0, surplusMinor: 0 });
    const line = r.root.findByType(MonthLine);
    expect(line.props.spendableMinor).toBeNull();
  });
  it('asks for income instead of showing a figure', () => {
    const all = texts(render({ incomeMinor: 0, spentMinor: 0, savingsMinor: 0, surplusMinor: 0 }));
    expect(all).toEqual(expect.arrayContaining(['Left to spend', '—', 'Add income to see what is left']));
  });
});

describe('month card with money carried over from earlier months', () => {
  // ₹1,00,000 income, ₹10,000 spent, ₹30,000 set aside, ₹20,000 carried in → ₹80,000 free.
  const base = {
    incomeMinor: 10_000_000,
    spentMinor: 1_000_000,
    savingsMinor: 3_000_000,
    surplusMinor: 8_000_000,
    carryMinor: 2_000_000,
  };

  it('says what the figure is out of, income and what carried over together, without double counting it', () => {
    const r = render(base);
    expect(texts(r)).toEqual(expect.arrayContaining(['Left to spend', '₹80,000']));
    expect(headline(r)).toContain('after spending and savings');
  });

  it('shows the carried amount as its own line in the sum', () => {
    const r = render({ ...base, dueMinor: 2_000_000 });
    act(() => disclosure(r).props.onPress());
    expect(texts(r)).toEqual(
      expect.arrayContaining([
        'Carried over',
        '+₹20,000',
        'Left to spend',
        '₹80,000',
        'Left after bills',
        '₹60,000',
      ])
    );
  });

  it('carries a shortfall as a minus in the sum, and leaves the amount out of the caption', () => {
    const r = render({ ...base, carryMinor: -1_000_000, surplusMinor: 5_000_000 });
    // A carried shortfall only lowers the headline: it is not part of what the figure is "out of".
    expect(headline(r)).toContain('after spending and savings');
    act(() => disclosure(r).props.onPress());
    expect(texts(r)).toEqual(expect.arrayContaining(['Carried over', '−₹10,000']));
  });

  it('says nothing about it when nothing carried over', () => {
    const all = texts(render({ ...base, carryMinor: 0, surplusMinor: 6_000_000 }));
    expect(all.join(' ')).not.toContain('carried over');
  });
});

describe('month card with savings withdrawals and carried shortfalls', () => {
  const withdrawn = {
    incomeMinor: 100_000,
    spentMinor: 150_000,
    savingsMinor: -100_000,
    carryMinor: 0,
    surplusMinor: 50_000,
  };

  it('keeps the actual free balance when a withdrawal funds spending beyond income', () => {
    const all = texts(render(withdrawn));
    expect(all).toEqual(expect.arrayContaining(['Left to spend', '₹500']));
    expect(all).not.toContain('Overspent by');
  });

  it('deducts outstanding bills once from a savings-funded balance', () => {
    const r = render({ ...withdrawn, dueMinor: 20_000 });
    expect(texts(r)).toEqual(expect.arrayContaining(['Left after bills', '₹300']));
    act(() => disclosure(r).props.onPress());
    expect(texts(r)).toEqual(expect.arrayContaining(['Left to spend', '₹500', 'Left after bills', '₹300']));
  });

  it('reports the actual remaining deficit after a smaller withdrawal', () => {
    const all = texts(render({ ...withdrawn, savingsMinor: -20_000, surplusMinor: -30_000 }));
    expect(all).toEqual(expect.arrayContaining(['Overspent by', '₹300']));
    expect(all).not.toContain('₹500');
  });

  it('includes a carried shortfall in the overspent headline', () => {
    const all = texts(render({ ...withdrawn, savingsMinor: 0, carryMinor: -20_000, surplusMinor: -70_000 }));
    expect(all).toEqual(expect.arrayContaining(['Overspent by', '₹700']));
    expect(all).not.toContain('₹500');
  });

  it('keeps a savings-funded balance usable when savings are hidden', () => {
    mockHideAmounts = true;
    try {
      const r = render(withdrawn);
      const all = texts(r);
      expect(all).toEqual(expect.arrayContaining(['Left to spend', '₹500']));
      expect(headline(r)).toContain('after deductions');
      expect(all).not.toContain('Overspent by');
      expect(all.join(' ')).not.toMatch(/savings/i);
    } finally {
      mockHideAmounts = false;
    }
  });
});

describe('month card when bills change without the period changing', () => {
  it('never shows a short state for a month whose figures have not landed yet', () => {
    // Same period key: Home keeps the old month on screen while the next one
    // loads, so a change to the bills figure alone must still add up.
    const props = {
      incomeMinor: 10_000_000,
      spentMinor: 1_000_000,
      savingsMinor: 0,
      surplusMinor: 9_000_000,
    };
    const r = render({ ...props, dueMinor: 0 });
    expect(texts(r)).toContain('Left to spend');
    act(() => {
      r.update(
        <ThisMonthHero
          periodKey="month:0"
          direction={0}
          canStepForward={false}
          onStep={jest.fn()}
          {...props}
          dueMinor={2_000_000}
        />
      );
    });
    const all = texts(r);
    expect(all).not.toContain('Short for bills');
    expect(all).toContain('Left after bills');
  });
});

it('omits zero bills from the summary', () => {
  const r = render({ dueMinor: 0 });
  expect(texts(r)).not.toContain('Bills left');
});

describe('month card: how this adds up', () => {
  const open = (r: ReactTestRenderer) => act(() => disclosure(r).props.onPress());

  it('opens the sum from the link, with no bills due, and closes it again', () => {
    const r = render();
    // The signed savings line (−₹99,500) is the sum’s alone: the legend shows that amount without a sign.
    const sumOpen = () => texts(r).includes('−₹99,500');
    expect(sumOpen()).toBe(false);
    open(r);
    expect(texts(r)).toEqual(
      expect.arrayContaining([
        'Income',
        '₹1,96,056',
        'Spent',
        '−₹95,762',
        'Saved',
        '−₹99,500',
        'Left to spend',
      ])
    );
    // No bills due: no bills lines.
    expect(texts(r)).not.toContain('Still to pay');
    expect(texts(r)).not.toContain('Left after bills');
    open(r);
    expect(sumOpen()).toBe(false);
  });

  it('is the same sum, with the bills lines, whether opened from the link or the figure', () => {
    const r = render({ dueMinor: 2_000_000 });
    open(r);
    expect(texts(r)).toEqual(expect.arrayContaining(['Still to pay', '−₹20,000', 'Left after bills']));
    // The figure toggles the same sum.
    act(() => disclosure(r).props.onPress());
    expect(texts(r)).not.toContain('Still to pay');
  });
  it('reports its state to a screen reader', () => {
    const r = render();
    expect(disclosure(r).props.accessibilityState).toEqual({ expanded: false });
    open(r);
    expect(disclosure(r).props.accessibilityState).toEqual({ expanded: true });
  });

  it('never shows the amount that went to savings when savings are hidden', () => {
    mockHideAmounts = true;
    try {
      const r = render({ carryMinor: 234_500 });
      open(r);
      const all = texts(r).join(' | ');
      expect(all).not.toContain('₹1,96,056');
      expect(all).not.toContain('Carried over');
      expect(all).toContain('Saved');
      expect(all).not.toContain('99,500');
      expect(all).toContain('₹••••');
    } finally {
      mockHideAmounts = false;
    }
  });

  it('is not there when there is no income to add up', () => {
    const r = render({ incomeMinor: 0, spentMinor: 0, savingsMinor: 0, surplusMinor: 0 });
    expect(r.root.findAll((n) => n.props.accessibilityHint === 'How it adds up')).toHaveLength(0);
  });

  it('still adds up when more went out than came in', () => {
    const r = render({
      incomeMinor: 5_000_000,
      spentMinor: 6_000_000,
      savingsMinor: 0,
      surplusMinor: -1_000_000,
    });
    open(r);
    expect(texts(r)).toEqual(
      expect.arrayContaining(['Income', '₹50,000', 'Spent', '−₹60,000', 'Left to spend'])
    );
  });
});

describe('month card: today and the free figure', () => {
  it('says the free figure once, in the headline, with no second "free" label', () => {
    expect(texts(render()).some((t) => t.endsWith(' free'))).toBe(false);
  });

  it('says what is left of the daily goal, and none left once it is spent', () => {
    expect(texts(render({ today: { spentMinor: 250_000, goalMinor: 500_000 } }))).toContain(
      '₹2,500 left of your daily goal'
    );
    expect(texts(render({ today: { spentMinor: 500_000, goalMinor: 500_000 } }))).toContain(
      '₹0 left of your daily goal'
    );
  });
  it('says a day far over the goal was a big day, not a slip', () => {
    expect(texts(render({ today: { spentMinor: 5_000_000, goalMinor: 500_000 } }))).toContain(
      'A big day, well past your daily goal'
    );
    expect(texts(render({ today: { spentMinor: 600_000, goalMinor: 500_000 } }))).toContain(
      '₹1,000 over your daily goal'
    );
  });
});

describe('month card: what can be spent a day', () => {
  it('shows the days left and a day’s allowance for the current month', () => {
    // ₹794 free over the 9 days after 22 October.
    const r = render();
    expect(texts(r)).toContain('₹88 a day');
    expect(
      r.root.findAll((n) => n.props.accessibilityLabel === '9 days left, about ₹88 a day').length
    ).toBeGreaterThan(0);
  });
  it('is left out of a past month, a month over its income, and one with nothing free', () => {
    expect(texts(render({ periodKey: 'month:-1' })).some((t) => t.includes('a day'))).toBe(false);
    expect(texts(render({ periodKey: 'month:-1' }))).not.toContain('22');
    expect(
      texts(render({ spentMinor: 25_000_000, savingsMinor: 0, surplusMinor: -5_395_000 })).some((t) =>
        t.includes('a day')
      )
    ).toBe(false);
    expect(texts(render({ surplusMinor: 0 })).some((t) => t.includes('a day'))).toBe(false);
  });
});

it('omits Bills left when a period has no current bill estimate', () => {
  const r = render({ periodKey: 'month:-1', dueMinor: null });
  expect(texts(r)).not.toContain('Bills left');
  act(() => disclosure(r).props.onPress());
  expect(texts(r)).not.toContain('Still to pay');
  act(() => r.unmount());
});

it('keeps every ready recap available from the calculation disclosure', () => {
  const month = jest.fn(),
    week = jest.fn();
  const r = render({
    recaps: [
      { key: 'month', label: 'September', onPress: month },
      { key: 'week', label: '12–18 Oct', onPress: week },
    ],
  });
  expect(r.root.findAll((n) => n.props.accessibilityLabel === 'View September recap')).toHaveLength(0);
  act(() => disclosure(r).props.onPress());
  act(() => byLabel(r, 'View September recap').props.onPress());
  act(() => byLabel(r, 'View 12–18 Oct recap').props.onPress());
  expect(month).toHaveBeenCalledTimes(1);
  expect(week).toHaveBeenCalledTimes(1);
});

describe('the month line', () => {
  const { MonthLine } = require('./MonthLine');

  it('draws the month for a month, and offers insights instead for a year', () => {
    const onSeeInsights = jest.fn();
    const r = render({ spendingTrend: { daily: [], today: '2026-10-22' }, onSeeInsights });
    expect(r.root.findAllByType(MonthLine)).toHaveLength(1);
    expect(r.root.findAll((n) => n.props.accessibilityLabel === 'See spending insights')).toHaveLength(0);
    act(() => r.update(hero({ periodKey: 'year:0', spendingTrend: null, onSeeInsights })));
    expect(r.root.findAllByType(MonthLine)).toHaveLength(0);
    act(() => byLabel(r, 'See spending insights').props.onPress());
    expect(onSeeInsights).toHaveBeenLastCalledWith('year:0');
    act(() => r.unmount());
  });

  it('runs from the 1st to today with the forecast, and a past month to its end without one', () => {
    const daily = [
      { date: '2026-10-01', totalMinor: 100_000 },
      { date: '2026-10-22', totalMinor: 204_500 },
    ];
    const r = render({ spendingTrend: { daily, today: '2026-10-22' } });
    const line = r.root.findByType(MonthLine);
    expect(line.props.curve.lastDay).toBe(22);
    expect(line.props.curve.points.at(-1).totalMinor).toBe(304_500);
    expect(line.props.forecast).toEqual({ projectedMinor: 10_370_000, byLabel: '30 Sept' });
    act(() =>
      r.update(hero({ periodKey: 'month:-1', spendingTrend: { daily: [], today: '2026-09-30' }, pace: null }))
    );
    const past = r.root.findByType(MonthLine);
    expect(past.props.curve.current).toBe(false);
    expect(past.props.curve.lastDay).toBe(30);
    expect(past.props.forecast).toBeNull();
    act(() => r.unmount());
  });

  it('draws the even pace to what the month has to spend: what went out plus what is still free', () => {
    const r = render({ dueMinor: 10_000 });
    const line = r.root.findByType(MonthLine);
    // ₹95,762 spent + (₹794 free − ₹100 still to pay).
    expect(line.props.spendableMinor).toBe(9_576_200 + 79_400 - 10_000);
    act(() => r.unmount());
  });
});

it('says how far spending is from an even pace through the month, only for the current month', () => {
  // 22 of 31 days: an even share of ₹96,556 is ₹68,524, and ₹95,762 has gone out.
  const r = render();
  expect(texts(r).some((t) => /^₹27,238 ahead of an even pace$/.test(t))).toBe(true);
  act(() => r.update(hero({ periodKey: 'month:-1', spendingTrend: { daily: [], today: '2026-09-30' } })));
  expect(texts(r).some((t) => t.includes('even pace'))).toBe(false);
  act(() => r.unmount());
});

it('holds today against the daily goal when one is set', () => {
  expect(texts(render({ today: { spentMinor: 204_500, goalMinor: 500_000 } }))).toContain(
    '₹2,955 left of your daily goal'
  );
  expect(texts(render({ today: { spentMinor: 600_000, goalMinor: 500_000 } }))).toContain(
    '₹1,000 over your daily goal'
  );
  expect(texts(render({ today: { spentMinor: 2_100_000, goalMinor: 500_000 } }))).toContain(
    'A big day, well past your daily goal'
  );
  expect(texts(render({ today: null })).some((t) => t.includes('daily goal'))).toBe(false);
});

it('keeps the entry shortcuts visible at large text sizes', () => {
  const spy = jest
    .spyOn(require('react-native'), 'useWindowDimensions')
    .mockReturnValue({ width: 360, fontScale: 2, height: 900, scale: 3 });
  try {
    const r = render({});
    const { HeroActions } = require('./HeroActions');
    const shortcuts = r.root.findByType(HeroActions);
    expect(StyleSheet.flatten(shortcuts.findAllByType(View)[0].props.style).flexDirection).toBe('column');
    for (const label of ['Add expense', 'Add income', 'Add transfer']) expect(byLabel(r, label)).toBeTruthy();
    act(() => r.unmount());
  } finally {
    spy.mockRestore();
  }
});

describe('month card: nothing jumps under the finger', () => {
  const order = (r: ReactTestRenderer) => r.root.findAll(() => true);
  const indexOf = (r: ReactTestRenderer, test: (n: ReturnType<typeof order>[number]) => boolean) =>
    order(r).findIndex(test);
  const link = (n: { props: Record<string, unknown> }) => n.props.accessibilityHint === 'How it adds up';

  it('opens the sum under the figure that opens it, above the month line', () => {
    const { MonthLine } = require('./MonthLine');
    const r = render();
    act(() => disclosure(r).props.onPress());
    const linkAt = indexOf(r, link);
    const sumAt = indexOf(r, (n) => n.type === Text && [n.props.children].flat().join('') === 'Income');
    const lineAt = indexOf(r, (n) => n.type === MonthLine);
    expect(linkAt).toBeGreaterThan(-1);
    expect(sumAt).toBeGreaterThan(linkAt);
    expect(lineAt).toBeGreaterThan(sumAt);
  });
});

describe('what the old legend and week chart explained, now in the sum', () => {
  it('explains the daily limit without refilling it from refunds', () => {
    const r = render({ today: { spentMinor: 27000, goalMinor: 50000 } });
    act(() => disclosure(r).props.onPress());
    const all = texts(r);
    expect(all).toEqual(expect.arrayContaining(['Daily limit', '₹500', 'Expenses today', '−₹270']));
    expect(all).toContain('Refunds and income do not refill your daily limit. Transfers are excluded.');
  });

  it('says the spent share and what saved means, and neither while amounts are hidden', () => {
    const r = render();
    act(() => disclosure(r).props.onPress());
    expect(texts(r).join(' ')).toContain('Spent is 49% of what you had to spend.');
    expect(texts(r).join(' ')).toContain(
      'Saved is transfers into savings and investments, minus withdrawals.'
    );
    act(() => r.unmount());
    mockHideAmounts = true;
    try {
      const hidden = render();
      act(() => disclosure(hidden).props.onPress());
      expect(texts(hidden).join(' ')).not.toMatch(/% of what you had|Saved is/);
    } finally {
      mockHideAmounts = false;
    }
  });
});
