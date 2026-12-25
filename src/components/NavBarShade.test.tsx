import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { NavBarShade } from './NavBarShade';

let mockBottom = 48;
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ bottom: mockBottom }) }));

const draw = () => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<NavBarShade />);
  });
  return tree;
};

it('covers a button bar and leaves a gesture line alone', () => {
  expect(draw().toJSON()).not.toBeNull();
  mockBottom = 24;
  expect(draw().toJSON()).toBeNull();
});
