import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';
import { SuuIllustration } from './SuuIllustration';

jest.mock('@/theme/AccentContext', () => ({ useAccent: () => ({ dot: '#FC7B5E' }) }));

it('keeps the sleeping z’s at the size of the drawing, unread by a screen reader', () => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<SuuIllustration size={48} pose="sleepy" />);
  });
  const zs = tree.root.findAllByType(Text);
  expect(zs).toHaveLength(2);
  for (const z of zs) {
    expect(z.props.allowFontScaling).toBe(false);
    expect(z.props.accessible).toBe(false);
  }
  act(() => tree.unmount());
});
