import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';
import { MonthFacts } from './MonthFacts';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());

let tree: ReactTestRenderer;
afterEach(() => act(() => tree.unmount()));
const texts = () => tree.root.findAllByType(Text).map((t) => [t.props.children].flat(Infinity).join(''));

const base = {
  income: 8500000,
  spent: 4860000,
  countedDays: 22,
  byMonth: false,
  inProgress: true,
  running: true,
  inputs: { everydaySpentMinor: 2160400, stillDueMinor: 640000 },
  estimateMinor: 6380000,
  budget: { limitMinor: 600000, spentMinor: 740000, count: 1 },
  budgetRows: [{ id: 'eat', name: 'Eating out', spentMinor: 740000, limitMinor: 600000 }],
  ready: true,
};

it('shows the month-end estimate and opens the budgets', () => {
  act(() => {
    tree = create(<MonthFacts {...base} />);
  });
  expect(texts()).toEqual(expect.arrayContaining(['Month end, kept', 'Everyday spend', 'Still due']));
  expect(texts()).not.toContain('Eating out');
  act(() =>
    tree.root.find((n) => n.props.accessibilityState?.expanded === false && !!n.props.onPress).props.onPress()
  );
  expect(texts()).toContain('Eating out');
});

it('shows the average, not a forecast, for a finished month', () => {
  act(() => {
    tree = create(
      <MonthFacts {...base} running={false} inProgress={false} inputs={null} estimateMinor={null} />
    );
  });
  expect(texts()).toContain('Average spend');
  expect(texts()).not.toContain('Month end, kept');
});
