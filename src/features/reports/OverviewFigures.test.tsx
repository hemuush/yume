import { create, act, ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';
import { OverviewFigures } from './OverviewFigures';
import { WhereItWent } from './WhereItWent';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
jest.mock('@/components/GrowFill', () => ({ GrowFill: () => null }));

const texts = (tree: ReactTestRenderer) =>
  tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));
const category = (id: string, totalMinor: number) => ({
  categoryId: id,
  name: id,
  color: '#8FCBFF',
  totalMinor,
  hasSubcategories: false,
  isSensitive: false,
});
const current = {
  incomeMinor: 100000,
  expenseMinor: 130000,
  netMinor: -30000,
  savingsContributionMinor: 0,
  categoryBreakdown: [category('Rent', 130000)],
  incomeBreakdown: [],
};
const past = {
  current,
  outlook: null,
  running: false,
  waiting: false,
  inputs: null,
  estimateMinor: null,
  spentToDateMinor: 130000,
  countedDays: 30,
  byMonth: false,
  inProgress: false,
  range: { start: '2026-09-01', end: '2026-09-30' },
  today: '2026-10-20',
  periodName: 'September',
  points: undefined,
  versus: [],
  onJump: jest.fn(),
};

it('says a shortfall for a period that spent more than came in', () => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<OverviewFigures {...past} />);
  });
  expect(texts(tree)).toEqual(expect.arrayContaining(['Spent', 'Shortfall', 'Income', 'A day']));
  expect(texts(tree)).not.toContain('Bills due');
  act(() => tree.unmount());
});

it('marks a category over its budget and links to budgets', () => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <WhereItWent
        categories={[category('Food', 90000)]}
        budget={{ limitMinor: 50000, spentMinor: 90000, count: 1 }}
        budgetRows={[
          { id: 'Food', name: 'Food', icon: 'x', color: '#000', spentMinor: 90000, limitMinor: 50000 },
        ]}
        iconOf={() => undefined}
        onOpen={() => {}}
        onBreakdown={() => {}}
      />
    );
  });
  expect(texts(tree)).toContain('Over budget');
  expect(texts(tree).join(' ')).toContain('over: Food');
  act(() => tree.unmount());
});

it('keeps the budgets on show in a period with nothing spent', () => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <WhereItWent
        categories={[]}
        budget={{ limitMinor: 50000, spentMinor: 0, count: 1 }}
        budgetRows={[]}
        iconOf={() => undefined}
        onOpen={() => {}}
        onBreakdown={() => {}}
      />
    );
  });
  expect(texts(tree)).toContain('Budgets');
  expect(texts(tree)).not.toContain('Breakdown ›');
  act(() => tree.unmount());
});

it('shows what is kept so far before a month has an estimate', () => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<OverviewFigures {...past} running inProgress />);
  });
  expect(texts(tree)).toContain('Shortfall so far');
  act(() => tree.unmount());
});

it('does not count refunds that exceed spending twice', () => {
  let tree!: ReactTestRenderer;
  const refunded = {
    ...current,
    expenseMinor: 0,
    excessRefundMinor: 50000,
    categoryBreakdown: [category('Food', 100000)],
  };
  act(() => {
    tree = create(<OverviewFigures {...past} current={refunded} />);
  });
  expect(texts(tree).join(' ')).toMatch(/1,000 in refunds offset category spending/);
  act(() => tree.unmount());
});
