import { act, create } from 'react-test-renderer';
import { QuickIcons } from './QuickIcons';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

it.each([
  [0, 'Scheduled'],
  [1, 'Scheduled, 1 needs a look'],
  [3, 'Scheduled, 3 need a look'],
])('says how many payments are waiting on Scheduled (%i)', (billsDue, label) => {
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(<QuickIcons billsDue={billsDue} />);
  });
  expect(
    tree.root.findAll((n) => n.props.accessibilityLabel === label && n.props.onPress).length
  ).toBeGreaterThan(0);
  act(() => tree.unmount());
});
