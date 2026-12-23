/**
 * A smooth SVG line through every point, left to right, that never rises above or dips below its points: a chart that
 * overshoots would show an amount that never was. (Monotone cubic, Fritsch-Carlson with harmonic slopes.)
 */
export function smoothPath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return '';
  const steps = points.slice(1).map((p, i) => {
    const across = p.x - points[i].x;
    return across > 0 ? (p.y - points[i].y) / across : 0;
  });
  const slope = points.map((_, i) => {
    if (i === 0) return steps[0] ?? 0;
    if (i === points.length - 1) return steps[i - 1];
    const before = steps[i - 1];
    const after = steps[i];
    return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
  });
  const n = (v: number) => v.toFixed(1);
  return points
    .map((p, i) => {
      if (i === 0) return `M${n(p.x)} ${n(p.y)}`;
      const from = points[i - 1];
      const third = (p.x - from.x) / 3;
      return `C${n(from.x + third)} ${n(from.y + slope[i - 1] * third)} ${n(p.x - third)} ${n(p.y - slope[i] * third)} ${n(p.x)} ${n(p.y)}`;
    })
    .join('');
}
