import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { ChangedGlow } from './ChangedGlow';

const OLD = '2020-01-01 00:00:00';
const glows = (tree: ReactTestRenderer) => tree.root.findAllByProps({ testID: 'changed-glow' }).length > 0;

describe('ChangedGlow', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('stays dark for a card seen for the first time, and lights when its figures change', () => {
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(<ChangedGlow id="goal:a" signature="1" createdAt={OLD} />);
    });
    expect(glows(tree)).toBe(false);
    act(() => tree.update(<ChangedGlow id="goal:a" signature="2" createdAt={OLD} />));
    expect(glows(tree)).toBe(true);
    act(() => tree.unmount());
  });

  it('lights a card that was made a moment ago', () => {
    const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(<ChangedGlow id="goal:new" signature="1" createdAt={now} />);
    });
    expect(glows(tree)).toBe(true);
    act(() => tree.unmount());
  });
});
