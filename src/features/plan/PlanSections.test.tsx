/**
 * Plan's new sections on their own: the prompts they show when there's nothing yet, goals with amounts
 * hidden, and the runway without a spending account. The full screen is in PlanScreen.test.tsx.
 */
import { create, act, ReactTestRenderer } from 'react-test-renderer';
import { Text, StyleSheet, View } from 'react-native';

jest.setTimeout(30000);
jest.mock('@/components/ModalSheet', () => ({
  ModalSheet: ({ children }: { children: React.ReactNode }) =>
    require('react').createElement(require('react-native').View, null, children),
}));
jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());

let mockHide = false;
jest.mock('@/theme/PrivacyContext', () => ({ usePrivacy: () => ({ hideAmounts: mockHide }) }));

import { ComingUpSection } from './ComingUpSection';
import { buildRunway } from './runway';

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
  expect(texts(tree).some((t) => t.includes(label))).toBe(true);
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

it('a preview row says what it is, not the day its heading already names', () => {
  const tree = render(
    <ComingUpSection
      preview
      groups={[
        {
          date: '2026-10-20',
          outMinor: 10000,
          items: [
            {
              key: 'b',
              title: 'Rent',
              kind: 'bill',
              dueDate: '2026-10-20',
              amountMinor: 10000,
              route: '/recurring',
            },
          ],
        },
      ]}
      today="2026-10-09"
      onOpen={jest.fn()}
    />
  );
  expect(texts(tree)).toContain('Bill');
  expect(texts(tree).some((t) => t.includes('Tue, 20 Oct'))).toBe(false);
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
    const { UpcomingDates } = require('./UpcomingDates');
    const runway = buildRunway(10000, items, '2026-10-09', 30);
    const tree = render(<UpcomingDates runway={runway} />);
    expect(tree.root.findAll((n) => n.props.horizontal === true).length).toBeGreaterThan(0);
    expect(tree.root.findAllByProps({ testID: 'outgoing-day-2026-10-11' })).toHaveLength(0);
    expect(tree.root.findAllByProps({ testID: 'outgoing-day-2026-10-09' })).toHaveLength(0);
    expect(texts(tree)).toContain('Bill');
    act(() => tree.root.findByProps({ testID: 'outgoing-day-2026-11-07' }).props.onPress());
    expect(texts(tree)).toContain('Later bill');
    act(() => tree.update(<UpcomingDates runway={buildRunway(999999, items, '2026-10-09', 30)} />));
    expect(
      tree.root.findByProps({ testID: 'outgoing-day-2026-11-07' }).props.accessibilityState.selected
    ).toBe(true);
    act(() => tree.update(<UpcomingDates runway={buildRunway(0, items.slice(0, 2), '2026-10-09', 30)} />));
    expect(texts(tree)).toContain('Bill');
    expect(texts(tree)).not.toContain('Salary');
    act(() => tree.unmount());
  });

  it('starts on All, lists every day under its heading, and marks late or close dates with a dot', () => {
    const { UpcomingDates } = require('./UpcomingDates');
    const { ComingUpSection } = require('./ComingUpSection');
    const item = (key: string, title: string, dueDate: string, kind: 'emi' | 'bill' = 'bill') => ({
      key,
      title,
      kind,
      dueDate,
      amountMinor: 10000,
      route: '/recurring' as const,
    });
    const runway = buildRunway(
      0,
      [item('a', 'Rent', '2026-10-09'), item('b', 'Gym', '2026-10-20'), item('c', 'Streaming', '2026-10-21')],
      '2026-10-09',
      30
    );
    const tree = render(
      <UpcomingDates
        runway={runway}
        today="2026-10-09"
        renderDays={(days: typeof runway.days) => (
          <ComingUpSection
            today="2026-10-09"
            onOpen={jest.fn()}
            groups={days.map((day) => ({ date: day.date, outMinor: day.outMinor, items: day.items }))}
          />
        )}
      />
    );
    // Every date's payments show at once, with a heading and total per day.
    expect(texts(tree)).toEqual(expect.arrayContaining(['Rent', 'Gym', 'Streaming']));
    expect(texts(tree).some((t) => t.startsWith('Today · '))).toBe(true);
    expect(texts(tree).filter((t) => t === '₹100 out')).toHaveLength(3);
    const chip = (date: string) => tree.root.findByProps({ testID: `outgoing-day-${date}` });
    expect(tree.root.findByProps({ testID: 'outgoing-day-all' }).props.accessibilityState.selected).toBe(
      true
    );
    // Rent is due today, so its date says so; the others carry no warning.
    expect(chip('2026-10-09').props.accessibilityLabel).toContain('due now or late');
    expect(chip('2026-10-20').props.accessibilityLabel).not.toContain('due');
    act(() => chip('2026-10-20').props.onPress());
    expect(texts(tree)).toContain('Gym');
    expect(texts(tree)).not.toContain('Rent');
    act(() => tree.root.findByProps({ testID: 'outgoing-day-all' }).props.onPress());
    expect(texts(tree)).toEqual(expect.arrayContaining(['Rent', 'Gym']));
    act(() => tree.unmount());
  });

  it('notes overdue payments in the day heading that counts them', () => {
    const { ComingUpSection } = require('./ComingUpSection');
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
    expect(texts(tree).some((t) => t.includes('incl. overdue'))).toBe(true);
    expect(texts(tree).some((t) => t.includes('Overdue by 2 days'))).toBe(true);
    act(() => tree.unmount());
  });

  it('does not net income against outgoing on the same day', () => {
    const { UpcomingDates } = require('./UpcomingDates');
    const runway = buildRunway(
      0,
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
    const tree = render(<UpcomingDates runway={runway} today="2026-10-09" />);
    expect(texts(tree).some((t) => t.includes('₹100'))).toBe(true);
    expect(texts(tree)).toContain('Rent');
    expect(texts(tree)).not.toContain('Salary');
    act(() => tree.root.findByProps({ testID: 'outgoing-day-2026-10-09' }).props.onPress());
    const income = tree.root.findAll(
      (node) =>
        node.props.accessibilityRole === 'radio' &&
        typeof node.props.onPress === 'function' &&
        node.findAllByType(Text).some((label) => label.props.children === 'Money in')
    )[0];
    act(() => income.props.onPress());
    expect(tree.root.findByProps({ testID: 'income-day-2026-10-09' }).props.accessibilityLabel).not.toContain(
      'due now or late'
    );
    const outgoing = tree.root.findAll(
      (node) =>
        node.props.accessibilityRole === 'radio' &&
        typeof node.props.onPress === 'function' &&
        node.findAllByType(Text).some((label) => label.props.children === 'Money out')
    )[0];
    act(() => outgoing.props.onPress());
    expect(
      tree.root.findByProps({ testID: 'outgoing-day-2026-10-09' }).props.accessibilityState.selected
    ).toBe(true);
    act(() => tree.unmount());
  });

  it('shows a useful empty state for income-only or empty forecasts', () => {
    const { UpcomingDates } = require('./UpcomingDates');
    const runway = buildRunway(
      900000,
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
    const tree = render(<UpcomingDates runway={runway} />);
    expect(texts(tree)).toContain('No upcoming outgoing payments');
    expect(texts(tree)).not.toContain('Salary');
    act(() => tree.update(<UpcomingDates runway={{ ...runway, days: [] }} />));
    expect(texts(tree)).toContain('No upcoming outgoing payments');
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
