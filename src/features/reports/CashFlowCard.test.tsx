jest.mock('@/components/ModalSheet', () => ({ ModalSheet: () => null }));
jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
/** The Trends in-and-out card and category tracks: made-up figures throughout. */
import { Text } from 'react-native';
import { create, act, ReactTestRenderer } from 'react-test-renderer';

jest.mock('@/lib/haptics', () => ({ haptics: { tap: jest.fn() } }));
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => true }));
// Bars and lines show their settled value, so nothing is still animating when a test ends.

import { CashFlowCard } from './CashFlowCard';
import { CategoryTracks } from './CategoryTracks';

const flow = ['Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct'].map((label, i) => ({
  label,
  incomeMinor: 8_000_000,
  expenseMinor: [5_000_000, 6_000_000, 9_000_000, 4_000_000, 5_000_000, 6_000_000, 2_500_000][i],
}));

const texts = (r: ReactTestRenderer) =>
  r.root.findAllByType(Text).map((t) => [t.props.children].flat(Infinity).join(''));

function render(ui: React.ReactElement) {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(ui);
  });
  return r;
}

describe('CashFlowCard', () => {
  it('reads the latest month as so far and shows the summary strip', () => {
    const shown = texts(render(<CashFlowCard points={flow} inProgress />));
    expect(shown.some((t) => t.startsWith('Oct so far · '))).toBe(true);
    expect(shown).toEqual(
      expect.arrayContaining(['Money in and out', 'Finished months', 'Avg kept', 'Best month', 'Months kept'])
    );
    expect(shown).toContain('5 of 6');
  });

  it('names the three figures of the month as one-line labels, Kept as on Overview, so they share a baseline', () => {
    const shown = texts(render(<CashFlowCard points={flow} inProgress />));
    expect(shown).toEqual(expect.arrayContaining(['Income', 'Spent', 'Kept']));
    // A two-line label ("Left after spending") dropped the third figure below the other two.
    expect(shown).not.toContain('Left after spending');
  });

  it('gives no share kept for the best month when every month was overspent', () => {
    const overspent = ['Jan', 'Feb', 'Mar'].map((label) => ({
      label,
      incomeMinor: 10000,
      expenseMinor: 20000,
    }));
    const shown = texts(render(<CashFlowCard points={overspent} inProgress={false} />));
    expect(shown).toContain('Jan');
    expect(shown.some((t) => t.includes('% kept'))).toBe(false);
  });

  it('reads the month in full for a screen reader, with what was kept', () => {
    const r = render(<CashFlowCard points={flow} inProgress />);
    const labels = r.root
      .findAll((n) => typeof n.props.onPress === 'function' && n.props.accessibilityState)
      .map((n) => n.props.accessibilityLabel as string);
    expect(labels.find((l) => l.startsWith('Oct so far,'))).toBeDefined();
    expect(labels.find((l) => l.startsWith('Jun,'))).toMatch(/overspent/);
    expect(labels.find((l) => l.startsWith('Apr,'))).toMatch(/, kept /);
  });

  it.each([
    { width: 360, fontScale: 1.3 },
    { width: 320, fontScale: 1 },
  ])('stacks the summary strip at $width dp and $fontScale text scale', (size) => {
    const RN = require('react-native');
    const stacked = (width: number, fontScale: number) => {
      const spy = jest
        .spyOn(RN, 'useWindowDimensions')
        .mockReturnValue({ width, height: 800, scale: 2, fontScale });
      const r = render(<CashFlowCard points={flow} inProgress />);
      spy.mockRestore();
      return r.root.findAll((n) => [n.props.style].flat(Infinity).some((x) => x?.flexDirection === 'column'))
        .length;
    };
    expect(stacked(size.width, size.fontScale)).toBeGreaterThan(stacked(390, 1));
  });

  it('ends at the last recorded bars and keeps the year-relative month link', () => {
    const monthLink = jest.fn(() => null);
    const points = flow.map((p, i) => ({ ...p, recorded: i < 3 }));
    const r = render(<CashFlowCard points={points} inProgress={false} monthLink={monthLink} />);
    expect(texts(r)).toContain('Jun');
    expect(texts(r)).not.toContain('Oct');
    expect(monthLink).toHaveBeenCalledWith(2, 7);
    act(() => r.unmount());
  });
  it('reads another month when its bars are tapped', () => {
    const r = render(<CashFlowCard points={flow} inProgress />);
    const jun = r.root.findAll((n) => n.props.accessibilityLabel?.startsWith('Jun,'))[0];
    act(() => jun.props.onPress());
    expect(texts(r).some((t) => t === 'Jun · more out than in')).toBe(true);
  });

  it('falls back to the latest month when the selected point leaves the chart', () => {
    const r = render(<CashFlowCard points={flow} inProgress />);
    try {
      const sep = r.root.findAll((n) => n.props.accessibilityLabel?.startsWith('Sep,'))[0];
      act(() => sep.props.onPress());
      act(() => r.update(<CashFlowCard points={flow.slice(0, 5)} inProgress />));
      expect(texts(r).some((t) => t.startsWith('Aug so far · '))).toBe(true);
    } finally {
      act(() => r.unmount());
    }
  });

  it('offers to open the picked month when it can be', () => {
    const open = jest.fn();
    const r = render(<CashFlowCard points={flow} inProgress monthLink={() => ({ name: 'October', open })} />);
    const link = r.root.findAll((n) => n.props.accessibilityRole === 'link')[0];
    act(() => link.props.onPress());
    expect(open).toHaveBeenCalled();
    expect(texts(r)).toContain('Open October ›');
  });

  it('is left out with too few months or no income', () => {
    expect(render(<CashFlowCard points={flow.slice(0, 2)} inProgress={false} />).toJSON()).toBeNull();
    const none = flow.map((p) => ({ ...p, incomeMinor: 0 }));
    expect(render(<CashFlowCard points={none} inProgress={false} />).toJSON()).toBeNull();
  });
});

describe('CategoryTracks', () => {
  const row = (id: string, name: string, nowMinor: number) => ({
    categoryId: id,
    name,
    color: '#8FE8C8',
    totalsMinor: [400_000, 400_000, 400_000, nowMinor],
    nowMinor,
    usualMinor: 400_000,
    pct: Math.round((nowMinor / 400_000) * 100),
  });
  const rows = ['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((n, i) =>
    row(`id-${n}`, `Cat ${n}`, 900_000 - i * 100_000)
  );
  // A row opens on press.
  const press = (r: ReactTestRenderer, match: (label?: string) => boolean) => {
    act(() => r.root.findAll((n) => n.props.onPress && match(n.props.accessibilityLabel))[0].props.onPress());
    act(() => {
      jest.advanceTimersByTime(300);
    });
  };
  beforeAll(() => jest.useFakeTimers());
  afterAll(() => jest.useRealTimers());

  it('shows three, expands to all, and opens a category', () => {
    const onOpen = jest.fn();
    const r = render(<CategoryTracks rows={rows} catById={new Map()} inProgress onOpen={onOpen} />);
    expect(texts(r)).toContain('Cat C');
    expect(texts(r)).not.toContain('Cat D');
    expect(texts(r)).toContain('4 more categories');
    press(r, (l) => !!l?.startsWith('Cat A,'));
    expect(onOpen).toHaveBeenCalledWith('id-A');
    press(r, (l) => l === undefined);
    expect(texts(r)).toContain('Cat G');
    expect(texts(r)).toContain('Show less');
    expect(r.root.findAll((n) => n.props.accessibilityState?.expanded === true).length).toBeGreaterThan(0);
    press(r, (l) => l === undefined);
    expect(texts(r)).not.toContain('Cat D');
  });

  it('keeps the usual amount with its word, so a wrapped line never strands the figure', () => {
    const r = render(
      <CategoryTracks rows={rows.slice(0, 1)} inProgress={false} catById={new Map()} onOpen={jest.fn()} />
    );
    const sub = texts(r).find((t) => t.includes('· usual'));
    expect(sub).toMatch(/· usual\u00A0₹/);
  });

  it('says "so far" while the month is still going', () => {
    const r = render(
      <CategoryTracks rows={rows.slice(0, 1)} catById={new Map()} inProgress onOpen={jest.fn()} />
    );
    expect(texts(r).some((t) => t.includes('so far · usual'))).toBe(true);
  });

  it('draws nothing without rows', () => {
    const r = render(<CategoryTracks rows={[]} catById={new Map()} inProgress={false} onOpen={jest.fn()} />);
    expect(r.toJSON()).toBeNull();
  });
});
