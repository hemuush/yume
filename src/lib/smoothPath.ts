export interface Point {
  x: number;
  y: number;
}

const n = (value: number) => Number(value.toFixed(2));

/**
 * One smooth line through points that run left to right, as an SVG path. A monotone cubic: it bends between points but
 * never past them, so a day with nothing spent never dips below the chart's foot. Empty for no points; one point is
 * only a move.
 */
export function smoothPath(points: Point[]): string {
  if (points.length === 0) return '';
  const slopes = points.slice(1).map((p, i) => (p.y - points[i].y) / (p.x - points[i].x));
  const tangents = points.map((_, i) => {
    if (slopes.length === 0) return 0;
    if (i === 0) return slopes[0];
    if (i === points.length - 1) return slopes[i - 1];
    // A peak or a trough is flat on top, so the line does not overshoot it.
    return slopes[i - 1] * slopes[i] <= 0 ? 0 : (slopes[i - 1] + slopes[i]) / 2;
  });
  slopes.forEach((slope, i) => {
    if (slope === 0) {
      tangents[i] = 0;
      tangents[i + 1] = 0;
      return;
    }
    const a = tangents[i] / slope;
    const b = tangents[i + 1] / slope;
    const size = Math.hypot(a, b);
    if (size > 3) {
      tangents[i] = (3 / size) * a * slope;
      tangents[i + 1] = (3 / size) * b * slope;
    }
  });
  return slopes.reduce(
    (path, _, i) => {
      const from = points[i];
      const to = points[i + 1];
      const third = (to.x - from.x) / 3;
      return `${path}C${n(from.x + third)} ${n(from.y + tangents[i] * third)} ${n(to.x - third)} ${n(to.y - tangents[i + 1] * third)} ${n(to.x)} ${n(to.y)}`;
    },
    `M${n(points[0].x)} ${n(points[0].y)}`
  );
}
