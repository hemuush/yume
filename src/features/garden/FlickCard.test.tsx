import { create, act } from 'react-test-renderer';
import { PanResponder, Text } from 'react-native';
import { FlickCard } from './FlickCard';
import { GardenMonthBack } from './GardenMonthBack';
import { buildGardenMonth } from './gardenMonth';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
let mockReduce = false;
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => mockReduce }));

const render = (node: React.ReactElement) => {
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(node);
  });
  return tree;
};
const texts = (tree: ReturnType<typeof create>) =>
  tree.root.findAllByType(Text).map((t) => [t.props.children].flat(Infinity).join(''));
const card = () => <FlickCard front={<Text>front</Text>} back={<Text>back</Text>} />;
const gesture = (dx: number, dy: number) => ({ dx, dy, vx: 0, vy: 0 }) as never;

beforeEach(() => {
  mockReduce = false;
});

it('picks the card up for a sideways drag and leaves a vertical one to the page', () => {
  const spy = jest.spyOn(PanResponder, 'create');
  render(card());
  const handlers = spy.mock.calls[0][0];
  expect(handlers.onMoveShouldSetPanResponder!({} as never, gesture(40, 5))).toBe(true);
  expect(handlers.onMoveShouldSetPanResponder!({} as never, gesture(5, 40))).toBe(false);
  expect(handlers.onPanResponderTerminationRequest!({} as never, gesture(0, 0))).toBe(false);
  spy.mockRestore();
});

it('is a still card with no back under reduced motion', () => {
  mockReduce = true;
  const spy = jest.spyOn(PanResponder, 'create');
  const tree = render(card());
  expect(texts(tree)).toEqual(['front']);
  expect(spy.mock.calls[0][0].onMoveShouldSetPanResponder!({} as never, gesture(40, 0))).toBe(false);
  spy.mockRestore();
});

it('counts the month on the back', () => {
  const series = [
    { date: '2026-12-01', streakDays: 1, tracked: true },
    { date: '2026-12-02', streakDays: 2, tracked: true },
    { date: '2026-12-03', streakDays: 0, tracked: true },
  ];
  const tree = render(<GardenMonthBack month={buildGardenMonth(series, '2026-12-03')} today="2026-12-03" />);
  expect(texts(tree)).toEqual(expect.arrayContaining(['2 of 3', 'Longest run · 2 days']));
});
