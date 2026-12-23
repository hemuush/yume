import type { CategoryBreakdownItem, PeriodComparison } from '@/db/reports';
import { allocateRoundedMinor, roundedMinor } from '@/lib/round';

export type Rect = { x: number; y: number; w: number; h: number };
export type SpendBlockTile = Rect & {
  key: string;
  /** A category opens its page; `rest` opens Breakdown; the others are only read. */
  kind: 'category' | 'rest' | 'uncategorised' | 'due' | 'left';
  name: string;
  amountMinor: number;
  category?: CategoryBreakdownItem;
};

/** Smallest side a tile you can press is given. */
const MIN_TILE = 44;
/** A tile thinner than this is a sliver, too thin to press. */
const THIN = 32;
/** Named tiles; the smaller rest share one. */
const MAX_TILES = 9;
/** The strips under the spending keep room for their figure, however small they are. */
const MIN_STRIP = 62;
const MIN_DUE = 72;
const MIN_SPENT = 120;

/** Squarified treemap: rows of tiles as near square as they go, each with its share of the area. */
export function squarify<T extends { weight: number }>(items: T[], area: Rect): (T & Rect)[] {
  const out: (T & Rect)[] = [];
  const total = items.reduce((sum, i) => sum + i.weight, 0);
  if (total <= 0 || area.w <= 0 || area.h <= 0) return out;
  const scale = (area.w * area.h) / total;
  let { x, y, w, h } = area;
  let left = items;
  while (left.length > 0) {
    const side = Math.min(w, h);
    // How stretched the worst tile of a row would be.
    const stretch = (row: T[]) => {
      const depth = row.reduce((sum, i) => sum + i.weight * scale, 0) / side;
      return Math.max(
        ...row.map((i) => {
          const length = (i.weight * scale) / depth;
          return Math.max(length / depth, depth / length);
        })
      );
    };
    let n = 1;
    while (n < left.length && stretch(left.slice(0, n + 1)) <= stretch(left.slice(0, n))) n++;
    // A small last tile alone on a long side would be a sliver: it joins the row before it.
    const after = left.slice(n).reduce((sum, i) => sum + i.weight * scale, 0);
    if (left.length - n === 1 && after / side < THIN) n++;
    const row = left.slice(0, n);
    const last = n === left.length;
    const wide = w >= h;
    const depth = last ? (wide ? w : h) : row.reduce((sum, i) => sum + i.weight * scale, 0) / side;
    // Tiles that would come out thinner than a finger take the difference from the longest beside them.
    const lengths = row.map((item) => (item.weight * scale) / depth);
    const least = Math.min(THIN, side / row.length);
    const longest = lengths.indexOf(Math.max(...lengths));
    lengths.forEach((length, i) => {
      if (i === longest || length >= least) return;
      lengths[longest] -= least - length;
      lengths[i] = least;
    });
    let at = 0;
    for (const [i, item] of row.entries()) {
      const length = lengths[i];
      out.push(
        wide ? { ...item, x, y: y + at, w: depth, h: length } : { ...item, x: x + at, y, w: length, h: depth }
      );
      at += length;
    }
    if (wide) {
      x += depth;
      w -= depth;
    } else {
      y += depth;
      h -= depth;
    }
    left = left.slice(n);
  }
  return out;
}

/**
 * One block for the period: its income, cut into the categories it went to, the bills still due and what is left.
 * With no income, or more spent than came in, the block is the spending (and the bills) alone.
 */
export function spendBlocks(
  current: Pick<PeriodComparison['current'], 'incomeMinor' | 'expenseMinor' | 'categoryBreakdown'>,
  dueMinor: number,
  width: number,
  height: number,
  /** The phone's text size: the strips' figures need more room as it grows. */
  scale = 1
) {
  const income = roundedMinor(current.incomeMinor);
  const spent = roundedMinor(current.expenseMinor);
  const due = Math.max(0, roundedMinor(dueMinor));
  const rows = current.categoryBreakdown
    .filter((c) => c.totalMinor > 0)
    .sort((a, b) => b.totalMinor - a.totalMinor);
  const amounts = allocateRoundedMinor(rows.map((c) => c.totalMinor));
  const gross = amounts.reduce((sum, a) => sum + a, 0);
  type Part = Pick<SpendBlockTile, 'key' | 'kind' | 'name' | 'amountMinor' | 'category'>;
  const parts: Part[] = rows.map((category, i) => ({
    key: category.categoryId,
    kind: 'category',
    name: category.name,
    amountMinor: amounts[i],
    category,
  }));
  if (parts.length > MAX_TILES) {
    const rest = parts.splice(MAX_TILES - 1);
    parts.push({
      key: 'rest',
      kind: 'rest',
      name: `${rest.length} more`,
      amountMinor: rest.reduce((sum, p) => sum + p.amountMinor, 0),
    });
  }
  if (spent > gross)
    parts.push({
      key: 'uncategorised',
      kind: 'uncategorised',
      name: 'Uncategorised',
      amountMinor: spent - gross,
    });

  const left = income - spent - due;
  const low = due + Math.max(0, left);
  const whole = spent + low;
  let cut = whole > 0 ? (height * spent) / whole : 0;
  if (parts.length === 0) cut = 0;
  else if (low === 0) cut = height;
  else cut = Math.max(MIN_SPENT, Math.min(height - MIN_STRIP * scale, cut));

  // A tile too small to press is drawn a little larger than its share.
  const total = parts.reduce((sum, p) => sum + p.amountMinor, 0);
  const floor = cut > 0 ? (total * MIN_TILE * MIN_TILE * 1.15) / (width * cut) : 0;
  const tiles: SpendBlockTile[] = squarify(
    parts.map((p) => ({ ...p, weight: Math.max(p.amountMinor, floor) })).sort((a, b) => b.weight - a.weight),
    { x: 0, y: 0, w: width, h: cut }
  ).map(({ weight: _weight, ...tile }) => tile);

  const strip = height - cut;
  if (low > 0) {
    const dueWidth =
      due === 0
        ? 0
        : left <= 0
          ? width
          : Math.max(MIN_DUE * scale, Math.min(width - 2 * MIN_DUE * scale, (width * due) / low));
    if (due > 0)
      tiles.push({
        key: 'due',
        kind: 'due',
        name: 'Still due',
        amountMinor: due,
        x: 0,
        y: cut,
        w: dueWidth,
        h: strip,
      });
    if (left > 0)
      tiles.push({
        key: 'left',
        kind: 'left',
        name: 'Left',
        amountMinor: left,
        x: dueWidth,
        y: cut,
        w: width - dueWidth,
        h: strip,
      });
  }
  return { tiles, income, spent, due, left, refunds: Math.max(0, gross - spent) };
}

/** The categories that moved most from the period before, in whole units, largest move first. */
export function whatChanged(
  current: CategoryBreakdownItem[],
  previous: CategoryBreakdownItem[],
  count = 3
): { category: CategoryBreakdownItem; diffMinor: number }[] {
  const before = new Map(previous.map((c) => [c.categoryId, c.totalMinor]));
  if (before.size === 0) return [];
  return current
    .filter((c) => c.totalMinor > 0)
    .map((category) => ({
      category,
      diffMinor: roundedMinor(category.totalMinor) - roundedMinor(before.get(category.categoryId) ?? 0),
    }))
    .filter((c) => c.diffMinor !== 0)
    .sort((a, b) => Math.abs(b.diffMinor) - Math.abs(a.diffMinor))
    .slice(0, count);
}
