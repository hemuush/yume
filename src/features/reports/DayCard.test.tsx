/** A day's sheet: the same empty state as everywhere else when nothing was spent that day. */
jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { EmptyState } from '@/components/EmptyState';
import { DayCard } from './DayCard';

it('shows the shared empty state for a day with no entries', async () => {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<DayCard txs={[]} catById={new Map()} />);
  });
  expect(tree.root.findByType(EmptyState).props.title).toBe('Nothing on this day.');
  act(() => tree.unmount());
});
