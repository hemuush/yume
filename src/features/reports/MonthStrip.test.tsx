import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';
import { MonthStrip } from './MonthStrip';
import { BudgetsBlock } from './BudgetsBlock';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());

let tree: ReactTestRenderer;
afterEach(() => act(() => tree.unmount()));
const texts = () => tree.root.findAllByType(Text).map((t) => [t.props.children].flat(Infinity).join(''));

const month = {
  income: 8500000,
  spent: 4860000,
  countedDays: 22,
  byMonth: false,
  inProgress: true,
  running: true,
  inputs: { everydaySpentMinor: 2160400, stillDueMinor: 640000 },
  estimateMinor: 6380000,
  ready: true,
};

it('shows where a running month will end', () => {
  act(() => {
    tree = create(<MonthStrip {...month} />);
  });
  expect(texts()).toEqual(expect.arrayContaining(['Month end, kept', 'Everyday spend', 'Still due']));
});

it('shows the average, not a forecast, for a finished month', () => {
  act(() => {
    tree = create(
      <MonthStrip {...month} running={false} inProgress={false} inputs={null} estimateMinor={null} />
    );
  });
  expect(texts()).toContain('Average spend');
  expect(texts()).not.toContain('Month end, kept');
});

it('lists three budgets and opens the rest', () => {
  const rows = ['Food', 'Groceries', 'Transport', 'Fun'].map((name) => ({
    id: name,
    name,
    icon: 'tag',
    color: '#8FCBFF',
    spentMinor: 100,
    limitMinor: 200,
  }));
  act(() => {
    tree = create(<BudgetsBlock budget={{ limitMinor: 800, spentMinor: 400, count: 4 }} rows={rows} />);
  });
  expect(texts()).not.toContain('Fun');
  act(() =>
    tree.root.find((n) => n.props.accessibilityState?.expanded === false && !!n.props.onPress).props.onPress()
  );
  expect(texts()).toContain('Fun');
});
