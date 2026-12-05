import { Text } from 'react-native';
import { act, create } from 'react-test-renderer';
import { ActivityDayBar, ActivityShowAll } from './ActivityDayBar';

const texts = (r: ReturnType<typeof create>) =>
  r.root.findAllByType(Text).map((t) => [t.props.children].flat().join(''));

it('names the day and says when it is empty', () => {
  let r!: ReturnType<typeof create>;
  act(() => {
    r = create(<ActivityDayBar label="Mon 14 Dec" empty spentMinor={null} hideAmounts={false} />);
  });
  expect(texts(r)).toEqual(['Mon 14 Dec', 'Nothing logged this day']);
  act(() => r.unmount());
});

it('writes what the day spent at the right, masked while amounts are hidden', () => {
  let r!: ReturnType<typeof create>;
  act(() => {
    r = create(<ActivityDayBar label="Sat 5 Dec" empty={false} spentMinor={412000} hideAmounts={false} />);
  });
  expect(texts(r)).toEqual(['Sat 5 Dec', '₹4,120']);
  act(() => r.update(<ActivityDayBar label="Sat 5 Dec" empty={false} spentMinor={412000} hideAmounts />));
  expect(texts(r).join(' ')).not.toContain('4,120');
  act(() => r.unmount());
});

it('opens the whole period from the link under the list', () => {
  const onShowAll = jest.fn();
  let r!: ReturnType<typeof create>;
  act(() => {
    r = create(<ActivityShowAll periodTitle="This week" onShowAll={onShowAll} />);
  });
  expect(texts(r)).toEqual(['See all of This week']);
  act(() => r.root.find((n) => n.props.accessibilityLabel === 'Show all of This week').props.onPress());
  expect(onShowAll).toHaveBeenCalledTimes(1);
  act(() => r.unmount());
});
