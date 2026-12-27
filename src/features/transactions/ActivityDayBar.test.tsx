import { Text } from 'react-native';
import { act, create } from 'react-test-renderer';
jest.mock('@expo/vector-icons/Feather', () => () => null);
import { ActivityDayBar, ActivityShowAll } from './ActivityDayBar';

const texts = (r: ReturnType<typeof create>) =>
  r.root.findAllByType(Text).map((t) => [t.props.children].flat().join(''));

it('names the day and says when it is empty', () => {
  let r!: ReturnType<typeof create>;
  act(() => {
    r = create(<ActivityDayBar label="Mon 14 Dec" empty spentMinor={null} hideAmounts={false} />);
  });
  expect(texts(r)).toEqual(['Mon 14 Dec', 'Nothing logged this day']);
  act(() =>
    r.update(<ActivityDayBar label="Mon 14 Dec" empty filtered spentMinor={null} hideAmounts={false} />)
  );
  expect(texts(r)).toEqual(['Mon 14 Dec', 'No entries match these filters']);
  act(() => r.unmount());
});

it('writes what the day spent at the right, masked while amounts are hidden', () => {
  let r!: ReturnType<typeof create>;
  act(() => {
    r = create(<ActivityDayBar label="Sat 5 Dec" empty={false} spentMinor={412000} hideAmounts={false} />);
  });
  expect(texts(r)).toEqual(['Sat 5 Dec', '₹4,120 spent']);
  act(() => r.update(<ActivityDayBar label="Sat 5 Dec" empty={false} spentMinor={412000} hideAmounts />));
  expect(texts(r).join(' ')).not.toContain('4,120');
  act(() => r.unmount());
});

it('keeps the paise of a day, as the entries under it do', () => {
  let r!: ReturnType<typeof create>;
  act(() => {
    r = create(<ActivityDayBar label="Sat 5 Dec" empty={false} spentMinor={1250} hideAmounts={false} />);
  });
  expect(texts(r)).toEqual(['Sat 5 Dec', '₹12.50 spent']);
  act(() => r.unmount());
});

it('steps to the day before or after from its chevrons, and disables one with nowhere to go', () => {
  const onPrev = jest.fn();
  let r!: ReturnType<typeof create>;
  act(() => {
    r = create(
      <ActivityDayBar label="Sat 5 Dec" empty={false} spentMinor={null} hideAmounts={false} onPrev={onPrev} />
    );
  });
  const by = (label: string) => r.root.find((n) => n.props.accessibilityLabel === label && n.props.onPress);
  act(() => by('Previous day').props.onPress());
  expect(onPrev).toHaveBeenCalledTimes(1);
  expect(by('Next day').props.disabled).toBe(true);
  act(() => r.unmount());
});

it('opens the whole period from the link under the list', () => {
  const onShowAll = jest.fn();
  let r!: ReturnType<typeof create>;
  act(() => {
    r = create(<ActivityShowAll scope="week" periodTitle="This week" onShowAll={onShowAll} />);
  });
  expect(texts(r)).toEqual(['Show full week']);
  act(() =>
    r.root.find((n) => n.props.accessibilityLabel === 'Show all entries for This week').props.onPress()
  );
  expect(onShowAll).toHaveBeenCalledTimes(1);
  act(() => r.unmount());
});
