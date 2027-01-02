/**
 * Scheduled's sections on their own: the dates ahead and their chart, each payment's row with its Pay and Record
 * pills, projected shortfalls, and what shows when nothing is due.
 */
import { useState } from 'react';
import { create, act, ReactTestRenderer } from 'react-test-renderer';
import { Text, StyleSheet, View } from 'react-native';

jest.setTimeout(30000);
jest.mock('@/components/ModalSheet', () => ({
  ModalSheet: ({ children }: { children: React.ReactNode }) =>
    require('react').createElement(require('react-native').View, null, children),
}));
jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());

jest.mock('@/theme/PrivacyContext', () => ({ usePrivacy: () => ({ hideAmounts: false }) }));

import { ComingUpSection } from './ComingUpSection';
import { buildRunway } from './runway';
import { UpcomingDates, upcomingSelection } from './UpcomingDates';

/** The dates as Scheduled shows them, keeping its own selection: each day's payments for the picked direction. */
function Dates({
  initialDate,
  ...props
}: Omit<React.ComponentProps<typeof UpcomingDates>, 'renderDays' | 'selection' | 'onSelectionChange'> & {
  initialDate?: string;
}) {
  const [selection, setSelection] = useState(() => upcomingSelection(initialDate));
  return (
    <UpcomingDates
      {...props}
      selection={selection}
      onSelectionChange={setSelection}
      renderDays={(days, mode) => (
        <ComingUpSection
          today={props.today}
          onOpen={jest.fn()}
          groups={days.map((day) => ({
            date: day.date,
            outMinor: mode === 'income' ? day.inMinor : day.outMinor,
            items: day.items.filter((item) => (item.kind === 'income') === (mode === 'income')),
          }))}
        />
      )}
    />
  );
}

function render(el: React.ReactElement) {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(el);
  });
  return tree;
}
const texts = (tree: ReactTestRenderer) =>
  tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));

// The rows count days from the real clock; pin only Date so the fixture's "today" is today.
beforeAll(() =>
  jest.useFakeTimers({
    now: new Date(2026, 9, 9, 9, 0, 0),
    doNotFake: [
      'setTimeout',
      'clearTimeout',
      'setInterval',
      'clearInterval',
      'setImmediate',
      'clearImmediate',
      'nextTick',
      'queueMicrotask',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'performance',
    ],
  })
);
afterAll(() => jest.useRealTimers());

it.each([
  ['2026-10-08', 'Overdue by 1 day'],
  ['2026-10-09', 'Due today'],
  ['2026-10-10', 'Due tomorrow'],
])('says how late or close the payment is for %s while retaining Pay', (date, label) => {
  const pay = jest.fn(),
    open = jest.fn();
  const item = {
    key: 'emi',
    title: 'Home loan',
    kind: 'emi' as const,
    dueDate: date,
    amountMinor: 10000,
    route: '/loans' as const,
    loanId: 'loan',
  };
  const tree = render(
    <ComingUpSection
      groups={[{ date, outMinor: 10000, items: [item] }]}
      today="2026-10-09"
      onOpen={open}
      onPay={pay}
    />
  );
  // A day still to come is said once, by the chip beside its date; the row then says what kind of payment it is.
  if (date > '2026-10-09') expect(texts(tree)).toEqual(expect.arrayContaining(['tomorrow', 'Loan EMI']));
  else expect(texts(tree).some((t) => t.includes(label))).toBe(true);
  // The icon is the only sign on screen that it is an EMI, so the row says it.
  expect(
    tree.root.findAll((n) => String(n.props.accessibilityLabel).startsWith(`Home loan, EMI, ${label}, `))
  ).not.toHaveLength(0);
  // The Pay pill ends the row; the row is the one tap target and opens the pay sheet.
  act(() =>
    tree.root
      .findAll(
        (n) =>
          typeof n.props.accessibilityLabel === 'string' &&
          n.props.accessibilityLabel.endsWith(', Pay') &&
          typeof n.props.onPress === 'function'
      )[0]
      .props.onPress()
  );
  expect(pay).toHaveBeenCalledWith('loan');
  expect(open).not.toHaveBeenCalled();
  act(() => tree.unmount());
});

describe('Runway card', () => {
  it('shows only outgoing dates in a scrollable row and preserves the selected date on refresh', () => {
    const items = [
      {
        key: 'bill',
        title: 'Bill',
        kind: 'bill' as const,
        dueDate: '2026-10-10',
        amountMinor: 20000,
        route: '/recurring' as const,
      },
      {
        key: 'income',
        title: 'Salary',
        kind: 'income' as const,
        dueDate: '2026-10-11',
        amountMinor: 900000,
        route: '/recurring' as const,
      },
      {
        key: 'later',
        title: 'Later bill',
        kind: 'bill' as const,
        dueDate: '2026-11-07',
        amountMinor: 10000,
        route: '/recurring' as const,
      },
    ];
    const runway = buildRunway(items, '2026-10-09', 30);
    const tree = render(<Dates runway={runway} today="2026-10-09" initialDate="2026-11-07" />);
    const step = (direction: string) =>
      tree.root.findByProps({ accessibilityLabel: direction + ' scheduled date' });
    expect(step('Next').props.disabled).toBe(true);
    act(() => step('Previous').props.onPress());
    expect(texts(tree)).toContain('Bill');
    expect(texts(tree)).not.toContain('Salary');
    expect(step('Previous').props.disabled).toBe(true);
    act(() => step('Next').props.onPress());
    expect(texts(tree)).toContain('Later bill');
    // The refreshed data keeps the selected day.
    expect(texts(tree)).toContain('Show all');
    act(() =>
      tree.update(
        <Dates runway={buildRunway(items, '2026-10-09', 30)} today="2026-10-09" initialDate="2026-11-07" />
      )
    );
    expect(tree.root.findAllByProps({ testID: 'outgoing-day-all' }).length).toBeGreaterThan(0);
    act(() => tree.root.findByProps({ testID: 'outgoing-day-all' }).props.onPress());
    expect(tree.root.findAllByProps({ testID: 'outgoing-day-all' })).toHaveLength(0);
    // A day's bar in the chart picks that date.
    const bar = () =>
      tree.root.find(
        (n) => n.props.testID === 'runway-day-2026-10-10' && typeof n.props.onPress === 'function'
      );
    act(() => bar().props.onPress());
    expect(texts(tree)).toContain('Bill');
    expect(texts(tree)).not.toContain('Later bill');
    expect(bar().props.accessibilityState).toEqual({ selected: true });
    act(() => tree.root.findByProps({ testID: 'outgoing-day-all' }).props.onPress());
    act(() =>
      tree.update(<Dates runway={buildRunway(items.slice(0, 2), '2026-10-09', 30)} today="2026-10-09" />)
    );
    expect(texts(tree)).toContain('Bill');
    expect(texts(tree)).not.toContain('Salary');
    act(() => tree.unmount());
  });

  it('draws a bar only for the days money moves on, and picks or clears that day', () => {
    const item = (key: string, dueDate: string, amountMinor: number) => ({
      key,
      title: key,
      kind: 'bill' as const,
      dueDate,
      amountMinor,
      route: '/recurring' as const,
    });
    const runway = buildRunway(
      [item('small', '2026-10-09', 10000), item('big', '2026-11-07', 90000)],
      '2026-10-09',
      30
    );
    const tree = render(<Dates runway={runway} today="2026-10-09" />);
    const days = () =>
      tree.root.findAll(
        (n) => String(n.props.testID).startsWith('runway-day-') && typeof n.props.onPress === 'function'
      );
    const { dayMonth } = require('@/lib/dateLabels');
    expect([...new Set(days().map((n) => n.props.accessibilityLabel))]).toEqual([
      'Today, ₹100',
      `${dayMonth('2026-11-07')}, ₹900`,
    ]);
    act(() => days()[0].props.onPress());
    expect(texts(tree)).toContain('small');
    expect(texts(tree)).not.toContain('big');
    act(() => days()[0].props.onPress());
    expect(texts(tree)).toEqual(expect.arrayContaining(['small', 'big']));
    act(() => tree.unmount());
  });

  it('lists every day under its heading, or just the one date a link picked', () => {
    const item = (key: string, title: string, dueDate: string, kind: 'emi' | 'bill' = 'bill') => ({
      key,
      title,
      kind,
      dueDate,
      amountMinor: 10000,
      route: '/recurring' as const,
    });
    const runway = buildRunway(
      [item('a', 'Rent', '2026-10-09'), item('b', 'Gym', '2026-10-20'), item('c', 'Streaming', '2026-10-21')],
      '2026-10-09',
      30
    );
    const tree = render(<Dates runway={runway} today="2026-10-09" initialDate="2026-10-20" />);
    // A date picked from a link lists only its own day, with a way back to all of them.
    expect(texts(tree).some((t) => t.startsWith('Due · '))).toBe(true);
    expect(texts(tree)).toContain('Gym');
    expect(texts(tree)).not.toContain('Rent');
    act(() => tree.root.findByProps({ testID: 'outgoing-day-all' }).props.onPress());
    // Every date's payments then show at once, with a heading and a plain total per day.
    expect(texts(tree)).toEqual(expect.arrayContaining(['Rent', 'Gym', 'Streaming']));
    expect(texts(tree).some((t) => t.startsWith('Today · '))).toBe(true);
    // Each day's total is written over its bar and beside its heading.
    expect(texts(tree).filter((t) => t === '₹100')).toHaveLength(6);
    // The header's calendar button opens the month grid.
    act(() => tree.update(<Dates runway={runway} today="2026-10-09" initialDate="2026-10-20" pickerOpen />));
    // The month grid: tapping a date says what it holds, and it can be shown on the page.
    const pressable = (testID: string) =>
      tree.root.findAll((n) => n.props.testID === testID && typeof n.props.onPress === 'function')[0];
    act(() => pressable('schedule-date-2026-10-21').props.onPress());
    expect(pressable('schedule-date-2026-10-21').props.accessibilityLabel).toContain('₹100 coming');
    act(() => pressable('schedule-date-show').props.onPress());
    expect(texts(tree)).toContain('Streaming');
    expect(texts(tree)).not.toContain('Gym');
    expect(texts(tree)).not.toContain('Rent');
    act(() => tree.unmount());
  });

  it('notes overdue payments on their own row, not in the day heading', () => {
    const tree = render(
      <ComingUpSection
        today="2026-10-09"
        onOpen={jest.fn()}
        groups={[
          {
            date: '2026-10-09',
            outMinor: 20000,
            items: [
              {
                key: 'late',
                title: 'Rent',
                kind: 'bill' as const,
                dueDate: '2026-10-07',
                amountMinor: 20000,
                route: '/recurring' as const,
              },
            ],
          },
        ]}
      />
    );
    expect(texts(tree).some((t) => t.includes('incl. overdue'))).toBe(false);
    expect(texts(tree).some((t) => t.includes('Overdue by 2 days'))).toBe(true);
    act(() => tree.unmount());
  });

  it('does not net income against outgoing on the same day', () => {
    const runway = buildRunway(
      [
        {
          key: 'in',
          title: 'Salary',
          kind: 'income',
          dueDate: '2026-10-09',
          amountMinor: 10000,
          route: '/recurring',
        },
        {
          key: 'out',
          title: 'Rent',
          kind: 'bill',
          dueDate: '2026-10-09',
          amountMinor: 10000,
          route: '/recurring',
        },
      ],
      '2026-10-09',
      1
    );
    const tree = render(<Dates runway={runway} today="2026-10-09" />);
    expect(texts(tree).some((t) => t.includes('₹100'))).toBe(true);
    expect(texts(tree)).toContain('Rent');
    expect(texts(tree)).not.toContain('Salary');
    const income = tree.root.findAll(
      (node) =>
        node.props.accessibilityRole === 'radio' &&
        typeof node.props.onPress === 'function' &&
        node.findAllByType(Text).some((label) => label.props.children === 'Money in')
    )[0];
    act(() => income.props.onPress());
    expect(texts(tree)).toContain('Salary');
    expect(texts(tree)).not.toContain('Rent');
    const outgoing = tree.root.findAll(
      (node) =>
        node.props.accessibilityRole === 'radio' &&
        typeof node.props.onPress === 'function' &&
        node.findAllByType(Text).some((label) => label.props.children === 'Money out')
    )[0];
    act(() => outgoing.props.onPress());
    expect(texts(tree)).toContain('Rent');
    act(() => tree.unmount());
  });

  it('shows a useful empty state for income-only or empty forecasts', () => {
    const runway = buildRunway(
      [
        {
          key: 'in',
          title: 'Salary',
          kind: 'income',
          dueDate: '2026-10-09',
          amountMinor: 10000,
          route: '/recurring',
        },
      ],
      '2026-10-09',
      1
    );
    const tree = render(<Dates runway={runway} today="2026-10-09" />);
    expect(texts(tree)).toContain('No scheduled payments');
    expect(texts(tree)).not.toContain('Salary');
    act(() => tree.update(<Dates runway={{ ...runway, days: [] }} today="2026-10-09" />));
    expect(texts(tree)).toContain('No scheduled payments');
    act(() => tree.unmount());
  });
});

it.each([
  [320, 1, true],
  [390, 1.5, true],
  [390, 1, false],
])('wraps compact row amounts at width %s and font scale %s', (width, fontScale, stacked) => {
  const rn = require('react-native');
  const dimensions = jest
    .spyOn(rn, 'useWindowDimensions')
    .mockReturnValue({ width, height: 800, scale: 1, fontScale });
  try {
    const { PlanMoneyRow } = require('./PlanMoneyRow');
    const tree = render(
      <PlanMoneyRow
        icon={null}
        title="A long category name"
        subtitle={null}
        value="₹10,000 over"
        progress={{ pct: 100, color: '#BD3547', animKey: 'k' }}
        accessibilityLabel="Open category"
        onPress={jest.fn()}
      />
    );
    const styles = tree.root.findAllByType(View).map((node) => StyleSheet.flatten(node.props.style));
    expect(styles.some((style) => style?.flexDirection === 'column')).toBe(stacked);
    act(() => tree.unmount());
  } finally {
    dimensions.mockRestore();
  }
});

it('keeps shortfalls compact and opens only a transfer draft on request', () => {
  const { router } = require('expo-router');
  const push = jest.spyOn(router, 'push').mockImplementation(() => {});
  try {
    const gap = {
      accountId: 'bank',
      name: 'HDFC',
      date: '2026-10-10',
      amountMinor: 25,
      currency: 'INR',
      canTransfer: true,
      availableMinor: 300000,
      dueMinor: 300025,
    };
    const tree = render(
      <Dates today="2026-10-09" runway={buildRunway([], '2026-10-09', 30)} shortfalls={[gap]} />
    );
    expect(texts(tree).join(' ')).toMatch(/HDFC may be .*0\.25 short/);
    act(() =>
      tree.root
        .findAll(
          (n) => n.props.accessibilityLabel?.includes?.('Review projected shortfalls') && n.props.onPress
        )[0]
        .props.onPress()
    );
    expect(push).not.toHaveBeenCalled();
    act(() =>
      tree.root
        .findAll(
          (n) => n.props.onPress && n.findAllByType(Text).some((t) => t.props.children === 'Review transfer')
        )
        .at(-1)!
        .props.onPress()
    );
    expect(push).toHaveBeenCalledWith({
      pathname: '/add-transaction',
      params: { type: 'transfer', toAccountId: 'bank', amount: '25' },
    });
  } finally {
    push.mockRestore();
  }
});

describe('Recording from a row', () => {
  const rule = (dueDate: string, extra: object = {}) => ({
    key: 'rule-r1',
    title: 'Rent',
    kind: 'bill' as const,
    dueDate,
    amountMinor: 20000,
    route: '/recurring' as const,
    ruleId: 'r1',
    confirm: true,
    ...extra,
  });
  const section = (item: ReturnType<typeof rule>, onRecord: jest.Mock, onRule: jest.Mock) =>
    render(
      <ComingUpSection
        today="2026-10-09"
        onOpen={jest.fn()}
        onRule={onRule}
        onRecord={onRecord}
        groups={[{ date: '2026-10-09', outMinor: 20000, items: [item] }]}
      />
    );
  const button = (tree: ReactTestRenderer, start: string) =>
    tree.root.findAll(
      (n) => String(n.props.accessibilityLabel).startsWith(start) && typeof n.props.onPress === 'function'
    )[0];

  it('records a due Confirm first entry from its pill, and still edits it from the row', () => {
    const record = jest.fn(),
      edit = jest.fn();
    const tree = section(rule('2026-10-09'), record, edit);
    act(() => button(tree, 'Record Rent').props.onPress());
    expect(record).toHaveBeenCalledWith('r1');
    expect(edit).not.toHaveBeenCalled();
    act(() => button(tree, 'Rent, ').props.onPress());
    expect(edit).toHaveBeenCalledWith('r1');
    act(() => tree.unmount());
  });

  it.each([
    ['not due yet', '2026-10-10', {}],
    ['posted automatically', '2026-10-09', { confirm: false }],
  ])('offers no Record when the entry is %s', (_, date, extra) => {
    const tree = section(rule(date, extra), jest.fn(), jest.fn());
    expect(texts(tree)).not.toContain('Record');
    act(() => tree.unmount());
  });

  it('says how late expected income is', () => {
    const tree = section(rule('2026-10-07', { kind: 'income' }), jest.fn(), jest.fn());
    expect(texts(tree)).toContain('2 days late');
    expect(texts(tree)).toContain('Record');
    act(() => tree.unmount());
  });
});
