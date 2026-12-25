jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
import { useState } from 'react';
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';

jest.mock('@expo/vector-icons/Feather', () => () => null);
jest.mock('@/lib/haptics', () => ({ haptics: { tap: jest.fn() } }));
jest.mock('@/components/ModalSheet', () => ({
  ModalSheet: ({ children }: { children: React.ReactNode }) =>
    require('react').createElement(require('react-native').View, null, children),
}));

import { buildRunway } from './runway';

function render(element: React.ReactElement) {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(element);
  });
  return tree;
}
const texts = (tree: ReactTestRenderer) =>
  tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));

afterEach(() => jest.restoreAllMocks());

it('reveals income-only dates and passes only the selected mode to its detail renderer', () => {
  const { UpcomingDates, upcomingSelection } = require('./UpcomingDates');
  const { buildDueItems, buildLoansSummary } = require('./planOverview');
  const schedule = buildRunway(
    0,
    buildDueItems(
      buildLoansSummary([], []).rows,
      [
        {
          id: 'salary',
          type: 'income',
          active: true,
          nextRunDate: '2026-10-22',
          amountMinor: 500000,
          label: 'Salary',
          frequency: 'monthly',
          intervalCount: 1,
        },
      ],
      [],
      '2026-11-18'
    ),
    '2026-10-20',
    30
  );
  const detail = jest.fn((days, mode) => (
    <Text>
      {mode}:{days.map((day: { inMinor: number }) => day.inMinor).join(',')}
    </Text>
  ));
  const Dates = () => {
    const [selection, setSelection] = useState(upcomingSelection);
    return (
      <UpcomingDates
        runway={schedule}
        today="2026-10-20"
        renderDays={detail}
        selection={selection}
        onSelectionChange={setSelection}
      />
    );
  };
  const tree = render(<Dates />);
  expect(texts(tree)).toContain('No upcoming outgoing payments');
  const income = tree.root.findAll((n) => n.props.accessibilityRole === 'radio' && n.props.onPress)[1];
  act(() => income.props.onPress());
  expect(detail.mock.calls.at(-1)?.[1]).toBe('income');
  expect(detail.mock.calls.at(-1)?.[0][0].inMinor).toBe(500000);
  act(() => tree.unmount());
});
