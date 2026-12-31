/** A loan's late EMIs fold into one row on Scheduled, and open again. */
import { create, act, type ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';
import { ComingUpSection } from './ComingUpSection';
import type { PlanDueItem } from './planOverview';

jest.mock('@/theme/AccentContext', () => ({ useAccent: () => ({ accent: '#8FCBFF' }) }));

const emi = (n: number, dueDate: string): PlanDueItem => ({
  key: `loan-car-${n}`,
  nextInstallment: n === 0,
  title: 'Car loan',
  kind: 'emi',
  dueDate,
  amountMinor: 820700,
  route: '/loans',
  loanId: 'car',
});

const texts = (tree: ReactTestRenderer) =>
  tree.root.findAllByType(Text).map((n) => [n.props.children].flat().join(''));

const render = (items: PlanDueItem[], onPay = jest.fn()) => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <ComingUpSection
        groups={[{ date: '2026-12-27', outMinor: 0, items }]}
        today="2026-12-27"
        onOpen={jest.fn()}
        onPay={onPay}
      />
    );
  });
  return tree;
};

const press = (tree: ReactTestRenderer, label: string) =>
  act(() => {
    tree.root
      .findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0]
      .props.onPress();
  });

it('shows several late EMIs as one row with their total, and opens them', () => {
  const onPay = jest.fn();
  const tree = render(
    [emi(0, '2026-10-30'), emi(1, '2026-11-30'), emi(2, '2026-12-20'), emi(3, '2026-12-30')],
    onPay
  );
  // The three late ones are one row; the one still to come keeps its own.
  expect(texts(tree).filter((t) => t === 'Car loan')).toHaveLength(2);
  expect(texts(tree)).toContain('3 overdue since 30 Oct');
  expect(texts(tree)).toContain('−₹24,621');
  press(tree, 'Car loan, EMI, 3 overdue since 30 Oct, −₹24,621, Pay the oldest');
  expect(onPay).toHaveBeenCalledWith('car');
  press(tree, 'Show all 3 overdue EMIs');
  expect(texts(tree).filter((t) => t === 'Car loan')).toHaveLength(4);
  press(tree, 'Show less overdue EMIs');
  expect(texts(tree).filter((t) => t === 'Car loan')).toHaveLength(2);
});

it('leaves a single late EMI as it is', () => {
  const tree = render([emi(0, '2026-12-20')]);
  expect(texts(tree)).not.toContain('Show all 1');
  expect(texts(tree)).toContain('−₹8,207');
});
