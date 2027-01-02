import { smoothPath } from './smoothPath';

/** Every height named in the path: ends and control points. */
const heights = (path: string) =>
  (path.match(/-?[\d.]+ -?[\d.]+/g) ?? []).map((pair) => Number(pair.split(' ')[1]));

it('is nothing for no points, and only a move for one', () => {
  expect(smoothPath([])).toBe('');
  expect(smoothPath([{ x: 10, y: 20 }])).toBe('M10 20');
});

it('ends each stretch on its point', () => {
  const path = smoothPath([
    { x: 0, y: 40 },
    { x: 30, y: 10 },
    { x: 60, y: 40 },
  ]);
  expect(path.startsWith('M0 40C')).toBe(true);
  expect(path).toContain(' 30 10C');
  expect(path.endsWith(' 60 40')).toBe(true);
});

it('never bends below the foot or above the tallest point', () => {
  const path = smoothPath([40, 40, 8, 40, 39, 12, 40].map((y, i) => ({ x: i * 30, y })));
  for (const y of heights(path)) {
    expect(y).toBeGreaterThanOrEqual(8);
    expect(y).toBeLessThanOrEqual(40);
  }
});
