/** Home's week as one line: a dot a day, hollow for a day not here, and each day said in words. Made-up figures. */
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { View } from 'react-native';
import { Circle, Path } from 'react-native-svg';
import { WeekLine } from './WeekLine';
import type { ActivityDaySpend } from './homeActivity';

// Sunday 27 December 2026 to Saturday 2 January 2027: only Friday and Saturday are January's.
const days: ActivityDaySpend[] = [
  ['2026-12-27', 0, true],
  ['2026-12-28', 0, true],
  ['2026-12-29', 0, true],
  ['2026-12-30', 0, true],
  ['2026-12-31', 0, true],
  ['2027-01-01', 50000, false],
  ['2027-01-02', 12500, false],
].map(([key, totalMinor, blank]) => ({
  key: key as string,
  totalMinor: totalMinor as number,
  blank: blank as boolean,
  today: key === '2027-01-02',
}));

function render(shown = days, hideAmounts = false) {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<WeekLine days={shown} hideAmounts={hideAmounts} />);
  });
  const chart = tree.root.findAllByType(View).find((v) => typeof v.props.onLayout === 'function')!;
  act(() => chart.props.onLayout({ nativeEvent: { layout: { width: 280 } } }));
  return tree;
}
const dots = (t: ReactTestRenderer) => t.root.findAllByType(Circle).map((c) => c.props);
const labels = (t: ReactTestRenderer) =>
  t.root
    .findAllByType(View)
    .map((v) => v.props.accessibilityLabel)
    .filter(Boolean);

it('draws a line through the days so far, and a hollow dot for each day that is not here', () => {
  const tree = render();
  expect(dots(tree).filter((d) => d.fill === 'none')).toHaveLength(5);
  // Friday, the dearest day, stands higher than Saturday, today, which has the large dot.
  const [friday, saturday] = dots(tree).filter((d) => d.fill !== 'none');
  expect(friday.cy).toBeLessThan(saturday.cy);
  expect(saturday.r).toBeGreaterThan(friday.r);
  expect(tree.root.findAllByType(Path).length).toBe(2);
});

it('needs two days to draw a line', () => {
  const first = days.map((d) => ({ ...d, blank: d.key !== '2027-01-02', today: d.key === '2027-01-02' }));
  expect(render(first).root.findAllByType(Path)).toHaveLength(0);
});

it('says each day and what it spent', () => {
  const said = labels(render());
  expect(said).toContain('Friday, ₹500');
  expect(said).toContain('Today, ₹125');
  expect(said).toContain('Sunday');
});

it('gives nothing away while amounts are hidden', () => {
  const tree = render(days, true);
  const [friday, saturday] = dots(tree).filter((d) => d.fill !== 'none');
  expect(friday.cy).toBe(saturday.cy);
  expect(labels(tree).join('|')).not.toContain('₹');
});
