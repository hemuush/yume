/**
 * Home's month card: the free-to-use headline with income and carry-over under it, chips for the spent
 * share, today and bills still to pay, the Add buttons, and stepping the period. All figures are made up.
 */
import { Text, StyleSheet, View } from 'react-native';
import { create, act, ReactTestInstance, ReactTestRenderer } from 'react-test-renderer';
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
jest.mock('@/components/MaterialCommunityIcons', () => () => null);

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
jest.mock('@/components/ModalSheet', () => ({
  ModalSheet: ({ visible, children }: { visible: boolean; children: React.ReactNode }) =>
    visible ? children : null,
}));

import { ModalSheet } from '@/components/ModalSheet';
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
// The sum is a sheet over the page: closing it is the sheet's own doing.
const closeSum = (r: ReactTestRenderer) =>
  act(() =>
    r.root
      .findAllByType(ModalSheet)
      .find((sheet) => sheet.props.title === 'How it adds up')!
      .props.onClose()
  );
const balanceControl = (r: ReactTestRenderer) =>
  r.root.find(
    (n) =>
      typeof n.props.onAccessibilityAction === 'function' &&
      n.props.accessibilityActions?.some((action: { name: string }) => action.name === 'decrement')
  );
const headline = (r: ReactTestRenderer) => balanceControl(r).props.accessibilityLabel;
const disclosure = (r: ReactTestRenderer) =>
  r.root.find((n) => n.props.accessibilityHint === 'How it adds up' && typeof n.props.onPress === 'function');

function hero(over: Partial<React.ComponentProps<typeof ThisMonthHero>> = {}) {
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
      spendingTrend={{
        daily: [{ date: '2026-10-22', totalMinor: 204_500 }],
        today: '2026-10-22',
        mode: 'week',
      }}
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
  it('leads with what is free to use, and what it is out of', () => {
    const r = render();
    const all = texts(r);
    expect(all).toEqual(
      expect.arrayContaining(['Left to spend', '₹794', 'Add expense', 'Income', 'Transfer'])
    );
    // The figures beside it stay scoped to this month.
    expect(all).toEqual(expect.arrayContaining(['Spent', 'Saved', '₹95,762', '₹99,500']));
    expect(all).not.toContain('Free');
    expect(
      r.root.findAll((n) => n.props.accessibilityLabel === 'Spent, ₹95,762, 49%').length
    ).toBeGreaterThan(0);
    expect(
      r.root.findAll((n) => n.props.accessibilityLabel === 'Saved, ₹99,500, 51%').length
    ).toBeGreaterThan(0);
    expect(headline(r)).toContain('after spending and savings');
    expect(all).not.toContain('49%');
    expect(all).not.toContain('Bills left');
    expect(all).toContain('How it adds up');
    expect(disclosure(r)).toBe(byLabel(r, 'Left to spend, ₹794'));
    // Left to spend is said once, as the headline.
    expect(all.filter((t) => t === 'Left to spend')).toHaveLength(1);
    // The shares are in the bar and the tray, not a chip; the pace waits under Details.
    expect(all.some((t) => t.endsWith('% spent'))).toBe(false);
    expect(all.some((t) => t.startsWith('On track'))).toBe(false);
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

  it('says when savings came from money you had before', () => {
    const r = render({ surplusMinor: 0, olderMinor: 5_000_000 });
    act(() => disclosure(r).props.onPress());
    expect(texts(r)).toEqual(expect.arrayContaining(['Covered by money you had before', '+₹50,000']));
  });

  it('says what is kept for goals and still going to savings', () => {
    const r = render({ goalsMinor: 2_000_000, comingMinor: 1_000_000 });
    act(() => disclosure(r).props.onPress());
    expect(texts(r)).toEqual(
      expect.arrayContaining(['Kept for goals', '−₹20,000', 'Going to savings this month', '−₹10,000'])
    );
  });

  it('leads with what is left after goals and savings to come, and shows nothing for none', () => {
    const r = render({ goalsMinor: 0, comingMinor: 0 });
    act(() => disclosure(r).props.onPress());
    expect(texts(r)).not.toContain('Kept for goals');
    expect(texts(r)).not.toContain('Going to savings this month');
    const short = render({ surplusMinor: -500_000, goalsMinor: 2_000_000 });
    expect(texts(short)).toEqual(expect.arrayContaining(['Short by', '₹5,000']));
    // More went out than came in, but part of the shortfall is money kept: it is not called overspending.
    const kept = render({
      incomeMinor: 100_000,
      spentMinor: 150_000,
      savingsMinor: 0,
      surplusMinor: -1_050_000,
      goalsMinor: 1_000_000,
    });
    expect(texts(kept)).toContain('Short by');
    expect(texts(kept)).not.toContain('Overspent by');
  });

  it('masks what goals and coming savings hold when amounts are hidden, and says nothing of older money', () => {
    mockHideAmounts = true;
    try {
      const r = render({ goalsMinor: 2_345_600, comingMinor: 1_234_500, olderMinor: 5_432_100 });
      act(() => disclosure(r).props.onPress());
      const all = texts(r).join(' | ');
      expect(all).toContain('Kept for goals');
      expect(all).toContain('Going to savings this month');
      for (const figure of ['23,456', '12,345', '54,321', 'Covered by']) expect(all).not.toContain(figure);
    } finally {
      mockHideAmounts = false;
    }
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
    const figure = balanceControl(r);
    expect(figure.props.accessibilityActions.map((a: { name: string }) => a.name)).toEqual([
      'decrement',
      'chooseDay',
    ]);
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

  it('takes bills off the headline and shows them in the legend', () => {
    const r = render(base);
    const all = texts(r);
    expect(all).toEqual(expect.arrayContaining(['Left after bills', '₹40,000', 'Bills left', '₹20,000']));
    expect(all).not.toContain('Left to spend');
    expect(headline(r)).toContain('after spending, savings and bills');
  });

  it('opens the sum from Bills left, and closes it again', () => {
    const r = render(base);
    // The sum ends on the headline’s own words; its bills line is the sum’s alone.
    expect(texts(r)).not.toContain('Still to pay');
    act(() => byLabel(r, 'Bills left, ₹20,000').props.onPress());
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
    closeSum(r);
    expect(texts(r)).not.toContain('Still to pay');
    act(() => r.unmount());
  });

  it('opens the same sum from each of the figures beside the headline', () => {
    const { haptics } = require('@/lib/haptics');
    haptics.tap.mockClear();
    const r = render(base);
    for (const label of ['Spent, ₹', 'Saved, ₹', 'Bills left, ₹']) {
      act(() => byLabel(r, label).props.onPress());
      expect(texts(r)).toContain('Still to pay');
      expect(byLabel(r, label).props.accessibilityState).toEqual({ expanded: true });
      closeSum(r);
      expect(texts(r)).not.toContain('Still to pay');
    }
    expect(haptics.tap).toHaveBeenCalledTimes(3);
    act(() => r.unmount());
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
    const all = texts(render({ ...base, dueMinor: 7_000_000 }));
    expect(all).toEqual(expect.arrayContaining(['Short for bills', '₹10,000', '₹70,000']));
  });

  it('is the plain Left to spend card when nothing is due', () => {
    const r = render({ ...base, dueMinor: 0 });
    const all = texts(r);
    expect(all).toEqual(expect.arrayContaining(['Left to spend', '₹60,000']));
    expect(headline(r)).toContain('after spending and savings');
    expect(all.some((t) => /bills/i.test(t))).toBe(false);
  });

  it('hides the set-aside amount in the sum when savings are hidden', () => {
    mockHideAmounts = true;
    try {
      const r = render(base);
      act(() => byLabel(r, 'Bills left, ₹20,000').props.onPress());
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
    const all = texts(render(hidden));
    expect(all).toEqual(expect.arrayContaining(['Left to spend', '₹30,000', 'Spent']));
    expect(all).not.toContain('Saved');
  });

  it('never prints or reads out the amount that went to savings', () => {
    const r = render(hidden);
    const everything = [...texts(r), ...labels(r)].join(' | ');
    expect(everything).not.toContain('60,000');
    expect(everything).not.toMatch(/savings|kept/i);
  });

  it('withholds the income-based spending and bill percentages from sight and speech', () => {
    const r = render({ ...hidden, dueMinor: 100_000 });
    expect(labels(r)).toContain('Spent, ₹10,000');
    expect(labels(r)).toContain('Bills left, ₹1,000');
    expect(
      labels(r)
        .filter((label) => /^(Spent|Bills left),/.test(label))
        .every((label) => !label.includes('%'))
    ).toBe(true);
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
  it('shows what was spent, not a shortfall with no amount', () => {
    const r = render({ incomeMinor: 0, spentMinor: 240_000, savingsMinor: 0, surplusMinor: -240_000 });
    expect(texts(r)).toContain('Spent so far');
    expect(texts(r)).not.toContain('Short by');
    expect(texts(r)).not.toContain('—');
  });

  it('asks for income instead of showing a figure', () => {
    const all = texts(render({ incomeMinor: 0, spentMinor: 0, savingsMinor: 0, surplusMinor: 0 }));
    expect(all).toEqual(expect.arrayContaining(['No income', '—', 'Add income to see what is left']));
  });

  it('says where a refund goes when it is all there is', () => {
    const all = texts(
      render({
        incomeMinor: 0,
        spentMinor: 0,
        savingsMinor: 0,
        surplusMinor: 50_000,
        refundOverMinor: 50_000,
      })
    );
    expect(all).toContain('a refund came in and carries to next month');
    expect(all).not.toContain('Add income to see what is left');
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

  it('leads with the free figure it is given, not adding what carried over to it again', () => {
    const r = render(base);
    expect(texts(r)).toEqual(expect.arrayContaining(['Left to spend', '₹80,000']));
    expect(headline(r)).toContain('after spending and savings');
  });

  it('shows the carried amount as its own line in the sum', () => {
    const r = render({ ...base, dueMinor: 2_000_000 });
    act(() => byLabel(r, 'Bills left, ₹20,000').props.onPress());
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
    const r = render({ ...base, carryMinor: 0, surplusMinor: 6_000_000 });
    act(() => disclosure(r).props.onPress());
    expect(texts(r)).toContain('−₹30,000'); // the sum is open
    expect(texts(r)).not.toContain('Carried over');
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
    // The signed savings line (−₹99,500) is the sum’s alone: the figure beside the headline has no sign.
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
    closeSum(r);
    expect(sumOpen()).toBe(false);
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
});

describe('month card: what can be spent a day', () => {
  it('shows a day’s allowance and the days left for the current month', () => {
    // ₹794 free over the 9 days after 22 October.
    const r = render();
    expect(texts(r)).toContain('₹88 a day');
    expect(JSON.stringify(r.toJSON())).toContain(' · 9 days left');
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

jest.mock('@/components/ActionSheet', () => ({ ActionSheet: () => null }));

it('offers a screen reader a day selector with only elapsed dates and opens the chosen day', () => {
  const { ActionSheet } = require('@/components/ActionSheet');
  const r = render({ spendingTrend: { daily: [], today: '2026-10-03' } });
  try {
    act(() => balanceControl(r).props.onAccessibilityAction({ nativeEvent: { actionName: 'chooseDay' } }));
    const menu = r.root.findByType(ActionSheet);
    expect(menu.props.items.map((item: { key: string }) => item.key)).toEqual(['3', '2', '1']);
    act(() => {
      menu.props.onClose();
      menu.props.items[1].onPress();
    });
    const selected = r.root.find(
      (node) => /Tap to go back$/.test(node.props.accessibilityLabel ?? '') && node.props.onPress
    );
    expect(selected.props.accessibilityLabel).toMatch(/(?:2 Oct|Oct 2)/);
    act(() => balanceControl(r).props.onAccessibilityAction({ nativeEvent: { actionName: 'chooseDay' } }));
    const items = r.root.findByType(ActionSheet).props.items;
    expect(
      items.filter((item: { picked?: boolean }) => item.picked).map((item: { key: string }) => item.key)
    ).toEqual(['2']);
    act(() => {
      r.root.findByType(ActionSheet).props.onClose();
      items[0].onPress();
    });
    expect(r.root.findAllByType(ActionSheet)).toHaveLength(0);
  } finally {
    act(() => r.unmount());
  }
});

describe('the allocation breakdown', () => {
  const { HeroLegend } = require('./HeroLegend');
  const withScreen = (size: { width: number; fontScale: number }, fn: () => void) => {
    const spy = jest
      .spyOn(require('react-native'), 'useWindowDimensions')
      .mockReturnValue({ ...size, height: 900, scale: 3 });
    try {
      fn();
    } finally {
      spy.mockRestore();
    }
  };

  const direction = (node: ReactTestInstance) =>
    StyleSheet.flatten(node.findAllByType(View)[0].props.style)?.flexDirection;

  it('puts the three figures one under another, beside the headline', () =>
    withScreen({ width: 392, fontScale: 1 }, () => {
      const r = render({ dueMinor: 10_000 });
      const legends = r.root.findAllByType(HeroLegend);
      expect(legends).toHaveLength(1);
      expect((legends[0].props.items as unknown[]).length).toBe(3);
      expect(direction(legends[0])).toBeUndefined();
      // The headline comes first, at the left; the figures after it, at its right.
      const nodes = r.root.findAll(() => true);
      expect(nodes.indexOf(legends[0])).toBeGreaterThan(
        nodes.findIndex((node) => node.props.accessibilityHint === 'How it adds up')
      );
      const labels = legends[0]
        .findAllByType(Text)
        .filter((node) => ['Spent', 'Saved', 'Bills left'].includes(node.props.children));
      expect(labels).toHaveLength(3);
      act(() => r.unmount());
    }));

  it('reads the headline from the left beside the figures, and centres it when it stands alone', () => {
    const align = (over: Parameters<typeof render>[0], width: number) => {
      let found: unknown;
      withScreen({ width, fontScale: 1 }, () => {
        const r = render(over);
        const label = r.root
          .findAllByType(Text)
          .find((node) => ['Left after bills', 'Left to spend'].includes(node.props.children))!;
        found = StyleSheet.flatten(label.props.style)?.textAlign;
        act(() => r.unmount());
      });
      return found;
    };
    expect(align({ dueMinor: 10_000 }, 392)).toBe('left');
    expect(align({ dueMinor: 10_000 }, 359)).toBe('center');
  });

  it('puts only what is still due on the coral tile', () =>
    withScreen({ width: 392, fontScale: 1 }, () => {
      const { homeInk } = require('@/theme/ink');
      const r = render({ dueMinor: 10_000 });
      // A pressable's style is a function of whether it is held.
      const fill = (label: string) => {
        const { style } = r.root.find(
          (n) => n.props.accessibilityLabel?.startsWith(`${label}, ₹`) && n.props.style
        ).props;
        return StyleSheet.flatten(typeof style === 'function' ? style({ pressed: false }) : style)
          ?.backgroundColor;
      };
      expect(fill('Bills left')).toMatch(homeInk.dueTile);
      expect(fill('Spent')).not.toMatch(homeInk.dueTile);
      act(() => r.unmount());
    }));

  it('drops the plus from “Add expense” when both would not fit on one line', () => {
    const { HeroActions } = require('./HeroActions');
    const Feather = require('@expo/vector-icons/Feather');
    const icons = (width: number, fontScale: number) => {
      let names: string[] = [];
      withScreen({ width, fontScale }, () => {
        const r = render({});
        names = r.root
          .findByType(HeroActions)
          .findAllByType(Feather)
          .map((n: ReactTestInstance) => n.props.name);
        act(() => r.unmount());
      });
      return names;
    };
    expect(icons(360, 1)).toContain('plus');
    expect(icons(360, 1.15)).not.toContain('plus');
    // Stacked, each button has the whole width again.
    expect(icons(360, 1.3)).toContain('plus');
  });

  it('keeps every row of the legend (still tappable)', () =>
    withScreen({ width: 412, fontScale: 1 }, () => {
      const r = render({ dueMinor: 10_000 });
      for (const label of ['Spent, ₹', 'Saved, ₹', 'Bills left, ₹']) {
        expect(byLabel(r, label)).toBeTruthy();
      }
      act(() => r.unmount());
    }));

  it('stacks the columns on a narrow phone or at large text, the headline first', () => {
    for (const size of [
      { width: 359, fontScale: 1 },
      { width: 412, fontScale: 1.3 },
    ]) {
      withScreen(size, () => {
        const r = render({ dueMinor: 10_000 });
        const split = r.root
          .findAllByType(View)
          .find((view) => StyleSheet.flatten(view.props.style)?.flexDirection === 'column');

        expect(split?.findAllByType(HeroLegend)).toHaveLength(1);
        act(() => r.unmount());
      });
    }
  });

  it('opens the same sum from the balance and from its link', () =>
    withScreen({ width: 392, fontScale: 1 }, () => {
      const r = render({ spendingTrend: { daily: [], today: '2026-10-22' } });
      const line = () =>
        r.root.find((n) => n.props.accessibilityLabel === 'How it adds up' && n.props.onPress);
      const balance = () =>
        r.root.find((n) => n.props.accessibilityHint === 'How it adds up' && n.props.onPress);
      for (const control of [balance, line]) {
        act(() => control().props.onPress());
        expect(balance().props.accessibilityState.expanded).toBe(true);
        expect(line().props.accessibilityState.expanded).toBe(true);
        expect(texts(r)).toContain('Income');
        closeSum(r);
        expect(balance().props.accessibilityState.expanded).toBe(false);
      }
      act(() => r.unmount());
    }));

  it('keeps the entry shortcuts visible at large text sizes', () =>
    withScreen({ width: 360, fontScale: 2 }, () => {
      const r = render({});
      const { HeroActions } = require('./HeroActions');
      const shortcuts = r.root.findByType(HeroActions);
      expect(StyleSheet.flatten(shortcuts.findAllByType(View)[0].props.style).flexDirection).toBe('column');
      for (const label of ['Add expense', 'Add income', 'Add transfer'])
        expect(byLabel(r, label)).toBeTruthy();
      act(() => r.unmount());
    }));

  it('lets a big figure shrink to fit its column rather than being cut off', () =>
    withScreen({ width: 412, fontScale: 1 }, () => {
      // The shared Text only shrinks a figure at normal text sizes (above 130% it wraps instead).
      const scale = jest.spyOn(require('@/hooks/useFontScale'), 'useFontScale').mockReturnValue(1);
      const r = render({ dueMinor: 10_000, spentMinor: 123_456_789_00, incomeMinor: 200_000_000_00 });
      const amount = r.root
        .findAllByType(Text)
        .find((t) => [t.props.children].flat().join('').startsWith('₹12,34,56'));
      expect(amount?.props.adjustsFontSizeToFit).toBe(true);
      expect(amount?.props.numberOfLines).toBe(1);
      act(() => r.unmount());
      scale.mockRestore();
    }));

  it('shows no allocation breakdown before there is any income', () =>
    withScreen({ width: 412, fontScale: 1 }, () => {
      const r = render({ incomeMinor: 0 });
      expect(r.root.findAllByType(HeroLegend)).toHaveLength(0);
      act(() => r.unmount());
    }));
});

it('formats net refunds as a credit in the sum', () => {
  const r = render({ spentMinor: -12500, surplusMinor: 9668100 });
  act(() => disclosure(r).props.onPress());
  expect(texts(r)).toContain('+₹125');
  act(() => r.unmount());
});

it('drops a picked day once the month rolls over', () => {
  const { ActionSheet } = require('@/components/ActionSheet');
  const picked = (r: ReactTestRenderer) =>
    r.root.findAll((n) => /Tap to go back$/.test(n.props.accessibilityLabel ?? '') && n.props.onPress).length;
  const r = render({ spendingTrend: { daily: [], today: '2026-10-31' } });
  act(() => balanceControl(r).props.onAccessibilityAction({ nativeEvent: { actionName: 'chooseDay' } }));
  act(() =>
    r.root
      .findByType(ActionSheet)
      .props.items.find((item: { key: string }) => item.key === '20')
      .onPress()
  );
  expect(picked(r)).toBeGreaterThan(0);
  act(() => r.update(hero({ spendingTrend: { daily: [], today: '2026-11-01' } })));
  expect(picked(r)).toBe(0);
  act(() => r.unmount());
});

it('never forecasts less than what is already spent, and starts a shortfall with the true minus sign', () => {
  const r = render({
    spentMinor: 1_234_000,
    surplusMinor: -500_000,
    dueMinor: 100_000,
    pace: { projectedMinor: 1_234_000, byLabel: '31 Oct' },
  });
  act(() => disclosure(r).props.onPress());
  expect(texts(r)).toEqual(expect.arrayContaining(['about ₹12,340', '−₹5,000', '−₹6,000']));
  act(() => r.unmount());
});
