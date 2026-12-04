import { Text } from 'react-native';
import { act, create } from 'react-test-renderer';
import { ActivityDayBar } from './ActivityDayBar';

it('names the day, says when it is empty, and opens the whole period', () => {
  const onShowAll = jest.fn();
  let r!: ReturnType<typeof create>;
  act(() => {
    r = create(<ActivityDayBar label="Mon 14 Dec" empty periodTitle="December" onShowAll={onShowAll} />);
  });
  const texts = r.root.findAllByType(Text).map((t) => [t.props.children].flat().join(''));
  expect(texts).toEqual(expect.arrayContaining(['Mon 14 Dec', 'Nothing logged this day', 'All of December']));
  act(() => r.root.find((n) => n.props.accessibilityLabel === 'Show all of December').props.onPress());
  expect(onShowAll).toHaveBeenCalledTimes(1);
  act(() => r.unmount());
});
