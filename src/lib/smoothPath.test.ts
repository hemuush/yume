import { smoothPath } from './smoothPath';

/** The highest and lowest a path's curve reaches, by walking it. */
function reach(d: string): [number, number] {
  const n = d.match(/-?[\d.]+/g)!.map(Number);
  let [y0] = [n[1]];
  let lo = y0;
  let hi = y0;
  for (let i = 2; i < n.length; i += 6) {
    const [, y1, , y2, , y3] = n.slice(i, i + 6);
    for (let t = 0; t <= 1; t += 0.05) {
      const u = 1 - t;
      const y = u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3;
      lo = Math.min(lo, y);
      hi = Math.max(hi, y);
    }
    y0 = y3;
  }
  return [lo, hi];
}

it('never rises above or dips below its points', () => {
  const [lo, hi] = reach(
    smoothPath([10, 80, 80, 20, 22, 90].map((y, i) => ({ x: i * (i % 2 ? 9 : 14) + i * 20, y })))
  );
  expect(lo).toBeGreaterThanOrEqual(9.9);
  expect(hi).toBeLessThanOrEqual(90.1);
});

it('copes with no points, one point and two on the same day', () => {
  expect(smoothPath([])).toBe('');
  expect(smoothPath([{ x: 1, y: 2 }])).toBe('M1.0 2.0');
  expect(
    smoothPath([
      { x: 0, y: 1 },
      { x: 0, y: 5 },
      { x: 4, y: 6 },
    ])
  ).not.toMatch(/NaN|Infinity/);
});
