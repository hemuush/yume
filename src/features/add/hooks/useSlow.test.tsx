import { act, create } from 'react-test-renderer';
import { Text } from '@/components/Text';
import { useSlow } from './useSlow';

const Probe = ({ waiting }: { waiting: boolean }) => (useSlow(waiting) ? <Text>slow</Text> : null);

it('says so only once a wait has lasted, and stops the moment it ends', () => {
  jest.useFakeTimers();
  let tree!: ReturnType<typeof create>;
  const slow = () => tree.toJSON() !== null;
  act(() => {
    tree = create(<Probe waiting />);
  });
  act(() => jest.advanceTimersByTime(150));
  expect(slow()).toBe(false);
  act(() => jest.advanceTimersByTime(50));
  expect(slow()).toBe(true);
  act(() => tree.update(<Probe waiting={false} />));
  expect(slow()).toBe(false);
  // A later quick wait starts counting again.
  act(() => tree.update(<Probe waiting />));
  expect(slow()).toBe(false);
  act(() => tree.unmount());
  jest.useRealTimers();
});
