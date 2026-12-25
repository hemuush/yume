import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { listBudgetsForMonth } from '@/db/budgets';
import { Text } from '@/components/Text';
import { AddBudgetCard } from './AddBudgetCard';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/db/budgets', () => ({ listBudgetsForMonth: jest.fn() }));
jest.mock('@/db/settings', () => ({ getCachedCurrency: () => 'INR' }));
jest.mock('@/theme/PrivacyContext', () => ({ usePrivacy: () => ({ hideAmounts: false }) }));

const food = {
  budget: { categoryId: 'food' },
  categoryName: 'Food',
  spentMinor: 300000,
  effectiveLimitMinor: 600000,
};

async function render(props: Partial<React.ComponentProps<typeof AddBudgetCard>> = {}) {
  (listBudgetsForMonth as jest.Mock).mockResolvedValue([food]);
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      <AddBudgetCard
        categoryId="food"
        parentId={null}
        categories={[]}
        date="2026-12-24"
        currency="INR"
        amountMinor={45000}
        refund={false}
        queued={[]}
        {...props}
      />
    );
  });
  return tree;
}
const said = (tree: ReactTestRenderer) =>
  tree.root.findAll((n) => typeof n.props.accessibilityLabel === 'string')[0]?.props.accessibilityLabel;

describe('AddBudgetCard', () => {
  it('takes this spend and the queued ones off what is left', async () => {
    const tree = await render();
    expect(said(tree)).toBe('Food budget after this, ₹2,550 left of ₹6,000');
    const queued = [{ type: 'expense', categoryId: 'food', date: '2026-12-20', amountMinor: 300000 }];
    expect(said(await render({ queued }))).toBe('Food budget after this, ₹450 over of ₹6,000');
  });

  it('gives queued money back to the budget, as it is staged (money in)', async () => {
    const back = { categoryId: 'food', date: '2026-12-20', amountMinor: 100000, type: 'income' };
    expect(said(await render({ queued: [{ ...back, isRefund: true }] }))).toBe(
      'Food budget after this, ₹3,550 left of ₹6,000'
    );
    expect(said(await render({ queued: [back] }))).toBe('Food budget after this, ₹2,550 left of ₹6,000');
  });

  it('adds money back, and uses the parent budget for a subcategory', async () => {
    const tree = await render({ refund: true, categoryId: 'zomato', parentId: 'food' });
    expect(said(tree)).toBe('Food budget after this, ₹3,450 left of ₹6,000');
  });

  it('shows nothing without a budget or for another currency', async () => {
    expect((await render({ categoryId: 'travel' })).root.findAllByType(Text)).toHaveLength(0);
    expect((await render({ currency: 'USD' })).root.findAllByType(Text)).toHaveLength(0);
  });
});
