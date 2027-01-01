/** The row of choices over Breakdown's list, and the shorter one over What changed. */
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Chip } from '@/components/Chip';
import { BreakdownChips, SpendFilterChips } from './SpendFilterChips';

const mounted: ReactTestRenderer[] = [];
afterEach(() => act(() => mounted.splice(0).forEach((tree) => tree.unmount())));

function render(el: React.ReactElement) {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(el);
  });
  mounted.push(tree);
  const chips = tree.root.findAllByType(Chip).map((c) => c.props as React.ComponentProps<typeof Chip>);
  return {
    labels: chips.map((c) => c.label),
    picked: chips.filter((c) => c.active).map((c) => c.label),
    press: (label: string) => act(() => chips.find((c) => c.label === label)!.onPress()),
  };
}
const breakdown = (over: Partial<React.ComponentProps<typeof BreakdownChips>> = {}) => {
  const onFlow = jest.fn();
  const onFilter = jest.fn();
  return {
    ...render(
      <BreakdownChips
        flow="expense"
        filter="all"
        byAccount={false}
        onFlow={onFlow}
        onFilter={onFilter}
        {...over}
      />
    ),
    onFlow,
    onFilter,
  };
};

it('offers all spending, its two parts and the income in one row', () => {
  const row = breakdown({ filter: 'bills' });
  expect(row.labels).toEqual(['Spending', 'Everyday', 'Bills', 'Income']);
  expect(row.picked).toEqual(['Bills']);
});

it('goes from income straight to a part of the spending, and back', () => {
  const income = breakdown({ flow: 'income', filter: 'everyday' });
  expect(income.picked).toEqual(['Income']);
  income.press('Everyday');
  expect(income.onFlow).toHaveBeenCalledWith('expense');
  expect(income.onFilter).toHaveBeenCalledWith('everyday');
  const spending = breakdown({ filter: 'everyday' });
  spending.press('Income');
  expect(spending.onFlow).toHaveBeenCalledWith('income');
  // The part that was picked waits for the way back.
  expect(spending.onFilter).not.toHaveBeenCalled();
});

it('has no parts by account, whose spending is not split into them', () => {
  const row = breakdown({ byAccount: true, filter: 'bills' });
  expect(row.labels).toEqual(['Spending', 'Income']);
  expect(row.picked).toEqual(['Spending']);
});

it('says only what part of the spending is compared in What changed', () => {
  const onChange = jest.fn();
  const row = render(<SpendFilterChips value="all" onChange={onChange} />);
  expect(row.labels).toEqual(['All', 'Everyday', 'Bills']);
  row.press('Bills');
  expect(onChange).toHaveBeenCalledWith('bills');
});
