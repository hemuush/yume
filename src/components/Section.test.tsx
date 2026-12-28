/** Section: its title is a heading for screen readers, and "See all" names what it opens. */
jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
import { StyleSheet, Text } from 'react-native';
import { create, act, ReactTestRenderer } from 'react-test-renderer';
import { Section } from './Section';

it('marks the title as a heading so a screen reader can jump between sections', () => {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(
      <Section
        title="This week"
        subtitle="₹6,804 spent in 7 days"
        onSeeAll={jest.fn()}
        actionLabel="Insights"
      >
        <Text>body</Text>
      </Section>
    );
  });
  const heading = r.root.find((n) => n.props.accessibilityRole === 'header');
  expect([heading.props.children].flat().join('')).toBe('This week');
  const action = r.root.find((n) => typeof n.props.onPress === 'function' && n.props.accessibilityLabel);
  expect(action.props.accessibilityLabel).toBe('Insights, This week');
  act(() => r.unmount());
});

it('gives compact section actions a full touch target and lets them wrap at large text sizes', () => {
  const dimensions = jest.spyOn(require('react-native'), 'useWindowDimensions').mockReturnValue({
    width: 360,
    height: 720,
    fontScale: 1.6,
    scale: 3,
  });
  let tree!: ReactTestRenderer;
  try {
    act(() => {
      tree = create(
        <Section compact title="Recent activity" actionLabel="Open all transactions" onSeeAll={jest.fn()}>
          <Text>Body</Text>
        </Section>
      );
    });
    const action = tree.root.find(
      (node) => typeof node.props.onPress === 'function' && node.props.accessibilityLabel
    );
    expect(StyleSheet.flatten(action.props.style)).toMatchObject({
      minHeight: 48,
      minWidth: 48,
      maxWidth: '100%',
      alignSelf: 'flex-start',
    });
  } finally {
    if (tree) act(() => tree.unmount());
    dimensions.mockRestore();
  }
});

it('centres a 48 dp "See all" on the 22 dp title, not on the title and its line together', () => {
  const dimensions = jest
    .spyOn(require('react-native'), 'useWindowDimensions')
    .mockReturnValue({ width: 412, height: 800, fontScale: 1, scale: 3 });
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <Section title="Accounts" subtitle="₹12,300 in hand" onSeeAll={jest.fn()}>
        <Text>Body</Text>
      </Section>
    );
  });
  const action = tree.root.find(
    (node) => typeof node.props.onPress === 'function' && node.props.accessibilityLabel
  );
  // The app-wide tightening of margins must not reach it: at -11 the link sits 2 dp under the title.
  expect(StyleSheet.flatten(action.props.style).marginTop).toBe(-13);
  act(() => tree.unmount());
  dimensions.mockRestore();
});
