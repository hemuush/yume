import { arcsOf, hitTest, RING, sliceOf, turnTo } from './ringGeometry';

const TAU = Math.PI * 2;

describe('arcsOf', () => {
  it('fills the ring in proportion, and keeps the smallest slice big enough to see', () => {
    const arcs = arcsOf([600, 399, 1]);
    expect(arcs[0].from).toBe(0);
    expect(arcs[2].to).toBeCloseTo(TAU);
    expect(arcs[2].to - arcs[2].from).toBeGreaterThan(0.07);
    expect((arcs[0].to - arcs[0].from) / (arcs[1].to - arcs[1].from)).toBeCloseTo(600 / 399, 5);
  });
  it('has nothing to draw when nothing is worth anything', () => {
    expect(arcsOf([0, 0])).toEqual([
      { from: 0, to: 0, middle: 0 },
      { from: 0, to: 0, middle: 0 },
    ]);
    expect(arcsOf([])).toEqual([]);
  });
});

describe('sliceOf', () => {
  const [half] = arcsOf([1, 1]);
  it('marks what was earned at the end of the slice, and nothing for a loss', () => {
    expect(sliceOf(half, 0.2, false).earned).not.toBeNull();
    expect(sliceOf(half, 0, false).earned).toBeNull();
    expect(sliceOf(half, -0.3, false).earned).toBeNull();
  });
  it('leaves the picture off a slice too thin for it', () => {
    expect(sliceOf(half, 0, false).icon).not.toBeNull();
    expect(sliceOf(arcsOf([1000, 1])[1], 0, false).icon).toBeNull();
  });
  it('draws whole shapes for one holding, many holdings and a picked one', () => {
    for (const count of [1, 2, 14, 60]) {
      for (const arc of arcsOf(Array.from({ length: count }, (_, i) => i + 1))) {
        const slice = sliceOf(arc, 0.3, count === 1, true);
        expect(slice.whole + (slice.earned ?? '')).not.toMatch(/NaN|Infinity/);
      }
    }
  });
});

describe('turning and touching', () => {
  it('brings a slice to the top by the shorter way', () => {
    for (const middle of [0.2, 1.5, 3.1, 4, 6.1]) {
      for (const now of [-7, -1, 0, 2.5, 9]) {
        const next = turnTo(middle, now);
        expect(Math.abs(next - now)).toBeLessThanOrEqual(Math.PI + 1e-9);
        expect(Math.cos(middle + next)).toBeCloseTo(1);
      }
    }
  });
  it('finds the slice under a touch, also once the ring has turned', () => {
    const arcs = arcsOf([1, 1, 1, 1]);
    const r = (RING.inner + RING.outer) / 2;
    expect(hitTest(r * 0.7, -r * 0.7, arcs, 0)).toBe(0);
    expect(hitTest(-r * 0.7, -r * 0.7, arcs, 0)).toBe(3);
    expect(hitTest(r * 0.7, -r * 0.7, arcs, Math.PI / 2)).toBe(3);
    expect(hitTest(4, 5, arcs, 0)).toBe('middle');
    expect(hitTest(RING.half * 1.3, 0, arcs, 0)).toBeNull();
  });
});
