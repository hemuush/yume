/** Home's opening and the small movements that hang on it: figures that run, the dot of an added expense, the slide. */
import { Text, View } from 'react-native';
import { act, create, ReactTestRenderer } from 'react-test-renderer';

let mockReduce = false;
jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => mockReduce }));

import { markJustAdded, resetJustAdded } from '@/lib/justAdded';
import { ExpenseDot, type Flight } from './ExpenseDot';
import { HomeOpening, openingPart, OPENING_MS, pop, Rise } from './homeOpening';
import { MonthDial } from './MonthDial';
import { runAt, RunningAmount } from './RunningAmount';

const text = (r: ReactTestRenderer) =>
  r.root
    .findAllByType(Text)
    .map((n) => [n.props.children].flat().join(''))
    .join(' ');
let tree: ReactTestRenderer | null = null;
const render = (node: React.ReactElement) => {
  act(() => {
    tree = create(node);
  });
  return tree!;
};
beforeEach(() => {
  mockReduce = false;
  jest.useFakeTimers();
  resetJustAdded();
});
afterEach(() => {
  act(() => tree?.unmount());
  tree = null;
  jest.useRealTimers();
});

it('runs every part of the opening from 0 to 1 and ends settled', () => {
  expect(openingPart(0, 100, 400)).toBe(0);
  expect(openingPart(OPENING_MS, 100, 400)).toBe(1);
  expect(openingPart(300, 100, 400)).toBeGreaterThan(0.5);
  expect(pop(1)).toBe(1);
  // The last section, Home's shortcuts, has landed when the opening is over.
  expect(openingPart(OPENING_MS, 110 + 5 * 70, 420)).toBe(1);
});

describe('a running figure', () => {
  it('ends exactly on its amount, in whole rupees on the way', () => {
    expect(runAt(100_000, 123_456, 14)).toBe(123_456);
    for (let step = 1; step < 14; step++) expect(runAt(0, 123_456, step) % 100).toBe(0);
  });

  it('runs from the old amount to the new one, and always speaks the new one', () => {
    const r = render(<RunningAmount minor={100_000} />);
    expect(text(r)).toBe('₹1,000');
    act(() => r.update(<RunningAmount minor={300_000} />));
    act(() => jest.advanceTimersByTime(120));
    expect(text(r)).not.toBe('₹3,000');
    expect(r.root.findAllByProps({ accessibilityLabel: '₹3,000' }).length).toBeGreaterThan(0);
    act(() => jest.advanceTimersByTime(800));
    expect(text(r)).toBe('₹3,000');
  });

  it('starts part of the way as Home opens and settles on the amount', () => {
    const r = render(
      <HomeOpening ready={false}>
        <RunningAmount minor={100_000} />
      </HomeOpening>
    );
    expect(text(r)).toBe('₹700');
    act(() => jest.advanceTimersByTime(800));
    expect(text(r)).toBe('₹1,000');
  });

  it('shows the amount at once with reduced motion', () => {
    mockReduce = true;
    const r = render(<RunningAmount minor={100_000} />);
    act(() => r.update(<RunningAmount minor={300_000} />));
    expect(text(r)).toBe('₹3,000');
  });
});

it('leaves everything in place from the first frame with reduced motion', () => {
  mockReduce = true;
  const r = render(
    <HomeOpening ready={false}>
      <Rise order={5}>
        <Text>Shortcuts</Text>
      </Rise>
    </HomeOpening>
  );
  const styles = r.root.findAllByType(View).map((n) => Object.assign({}, ...[n.props.style].flat()));
  expect(styles).toContainEqual(
    expect.objectContaining({
      opacity: 1,
      transform: [{ perspective: 700 }, { translateY: 0 }, { rotateX: '0deg' }],
    })
  );
});

describe('an expense just added', () => {
  const way: Flight = { from: { x: 90, y: 400 }, to: { x: 40, y: 150 } };
  const dot = (ids: string[], route: () => Flight | null, onLand: () => void) => (
    <ExpenseDot ids={ids} route={route} onLand={onLand} />
  );

  it('lands once, after its flight', () => {
    const onLand = jest.fn();
    markJustAdded(['a']);
    const r = render(dot(['a'], () => way, onLand));
    act(() => jest.advanceTimersByTime(300));
    expect(onLand).not.toHaveBeenCalled();
    act(() => jest.advanceTimersByTime(700));
    expect(onLand).toHaveBeenCalledTimes(1);
    act(() => r.update(dot(['a', 'b'], () => way, onLand)));
    act(() => jest.advanceTimersByTime(2000));
    expect(onLand).toHaveBeenCalledTimes(1);
  });

  it('does nothing for entries that were not just added', () => {
    const onLand = jest.fn();
    render(dot(['old'], () => way, onLand));
    act(() => jest.advanceTimersByTime(2000));
    expect(onLand).not.toHaveBeenCalled();
  });

  it('answers without flying when the ring is out of view', () => {
    const onLand = jest.fn();
    markJustAdded(['a']);
    render(dot(['a'], () => null, onLand));
    act(() => jest.advanceTimersByTime(230));
    expect(onLand).toHaveBeenCalledTimes(1);
  });
});

describe('sliding round the ring', () => {
  const at = (x: number, y: number) => ({ nativeEvent: { pageX: x, pageY: y } });
  function ring(onSlideToDay: (day: number) => void) {
    act(() => {
      tree = create(
        <MonthDial
          daily={[]}
          today="2026-12-22"
          currentMonth
          progressLabel="Day 22 of 31"
          size={192}
          onSlideToDay={onSlideToDay}
        />,
        { createNodeMock: () => ({ measure: (cb: (...n: number[]) => void) => cb(0, 0, 192, 192, 0, 0) }) }
      );
    });
    return tree!.root.find((n) => typeof n.type === 'string' && n.props.onTouchStart);
  }

  it('picks the day under a finger that rests on it', () => {
    const picked = jest.fn();
    const host = ring(picked);
    act(() => host.props.onTouchStart(at(180, 96)));
    act(() => jest.advanceTimersByTime(100));
    expect(picked).not.toHaveBeenCalled();
    act(() => jest.advanceTimersByTime(100));
    expect(picked).toHaveBeenCalledWith(9);
  });

  it('leaves a quick drag to the scroll, and a touch in the middle to the balance', () => {
    const picked = jest.fn();
    const host = ring(picked);
    act(() => host.props.onTouchStart(at(180, 96)));
    act(() => host.props.onTouchMove(at(180, 130)));
    act(() => jest.advanceTimersByTime(400));
    act(() => host.props.onTouchStart(at(96, 96)));
    act(() => jest.advanceTimersByTime(400));
    expect(picked).not.toHaveBeenCalled();
  });
});
