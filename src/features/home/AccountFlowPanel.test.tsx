import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import type { AccountFlow } from '@/db/ledger';
import { AccountFlowPanel } from './AccountFlowPanel';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());

const flow: AccountFlow = {
  inMinor: 500,
  outMinor: 200,
  incomeMinor: 500,
  expenseMinor: 200,
  transferInMinor: 0,
  transferOutMinor: 0,
};
const panel = (value: AccountFlow | null) => (
  <AccountFlowPanel flow={value} when="this month" money={(minor) => `₹${minor}`} gapAbove={false} />
);

it('holds the place of In, Out and Net while they load, then shows the figures', () => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(panel(null));
  });
  const loading = () =>
    new Set(
      tree.root
        .findAll((n) => n.props.accessibilityRole === 'progressbar')
        .map((n) => n.props.accessibilityLabel)
    );
  try {
    expect([...loading()]).toEqual(['In, loading', 'Out, loading', 'Net, loading']);
    act(() => tree.update(panel(flow)));
    expect(loading().size).toBe(0);
    expect(JSON.stringify(tree.toJSON())).toContain('+₹500');
  } finally {
    act(() => tree.unmount());
  }
});
