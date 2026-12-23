import type { CategoryBreakdownItem, PeriodComparison } from '@/db/reports';
import { allocateRoundedMinor, roundedMinor } from '@/lib/round';

export type Rect = { x: number; y: number; w: number; h: number };
export type SpendBlockTile = Rect & {
  key: string;
  /** A category opens its page; `rest` opens Breakdown; spending with no category is only read. */
  kind: 'category' | 'rest' | 'uncategorised';
  name: string;
  amountMinor: number;
  category?: CategoryBreakdownItem;
};

/** Tiles in all; the smaller rest share the last. */
const MAX_TILES = 9;
/** Categories under this share of the spending join "more", when there are at least two of them. */
const SMALL = 0.028;

/** The room a tile needs for its name and its figure. */
const TILE_W = 100;
const TILE_H = 60;

/** Three tiles side by side, or two at large text; a narrow phone still fits three by giving each a few dp less. */
const tilesAcross = (width: number, scale: number) =>
  Math.max(2, Math.min(3, Math.floor((width + 12) / (TILE_W * scale))));

/** How tall the block is: less for a few categories, and never less than the rows of tiles need at large text. */
function blockHeight(count: number, width: number, scale: number): number {
  const rows = Math.ceil(count / tilesAcross(width, scale));
  return Math.round(
    Math.max((count <= 1 ? 120 : count <= 3 ? 190 : 300) * Math.min(1.4, scale), rows * TILE_H * scale)
  );
}

/**
 * Tiles in rows of up to three, the largest beside two smaller ones where that is squarer. Every tile keeps room for
 * its name and figure; past that each has its share of the area. Of all the ways to cut the rows, the one that stays
 * nearest the shares and nearest square is drawn.
 */
export function mosaic<T extends { weight: number }>(items: T[], area: Rect, scale = 1): (T & Rect)[] {
  const total = items.reduce((sum, i) => sum + i.weight, 0);
  if (total <= 0 || area.w <= 0 || area.h <= 0) return [];
  const across = tilesAcross(area.w, scale);
  type Row = { items: T[]; beside: boolean };
  /** Shares `length` by weight; none comes out under `least`, and the others give what that takes. */
  const share = (weights: number[], length: number, least: number) => {
    const floor = Math.min(least, length / weights.length);
    let fixed = new Set<number>();
    for (;;) {
      const free = weights.reduce((sum, w, i) => sum + (fixed.has(i) ? 0 : w), 0);
      const room = length - fixed.size * floor;
      const out = weights.map((w, i) => (fixed.has(i) ? floor : free > 0 ? (room * w) / free : 0));
      const short = out.flatMap((v, i) => (!fixed.has(i) && v < floor - 0.01 ? [i] : []));
      if (short.length === 0 || fixed.size + short.length >= weights.length) return out;
      fixed = new Set([...fixed, ...short]);
    }
  };
  const sum = (list: T[]) => list.reduce((acc, i) => acc + i.weight, 0);
  const place = (rows: Row[]) => {
    const heights = share(
      rows.map((r) => sum(r.items)),
      area.h,
      TILE_H * scale
    );
    const out: (T & Rect)[] = [];
    let y = area.y;
    rows.forEach((row, r) => {
      const h = heights[r];
      if (row.beside) {
        const [first, ...rest] = row.items;
        const [w] = share([first.weight, sum(rest)], area.w, TILE_W * scale);
        out.push({ ...first, x: area.x, y, w, h });
        let at = y;
        share(
          rest.map((i) => i.weight),
          h,
          TILE_H * scale
        ).forEach((part, i) => {
          out.push({ ...rest[i], x: area.x + w, y: at, w: area.w - w, h: part });
          at += part;
        });
      } else {
        let x = area.x;
        share(
          row.items.map((i) => i.weight),
          area.w,
          TILE_W * scale
        ).forEach((w, i) => {
          out.push({ ...row.items[i], x, y, w, h });
          x += w;
        });
      }
      y += h;
    });
    return out;
  };
  const cost = (tiles: (T & Rect)[]) =>
    tiles.reduce((acc, t) => {
      const ideal = t.weight / total;
      const got = (t.w * t.h) / (area.w * area.h);
      const cramped = t.h < TILE_H * scale - 0.5 ? 100 : 0;
      return acc + ideal * Math.max(t.w / t.h, t.h / t.w) + 2 * Math.abs(got - ideal) + cramped;
    }, 0);
  let best: (T & Rect)[] = [];
  let bestCost = Infinity;
  const cut = (left: T[], rows: Row[]) => {
    if (left.length === 0) {
      const tiles = place(rows);
      const c = cost(tiles);
      if (c < bestCost) [best, bestCost] = [tiles, c];
      return;
    }
    if (rows.length === 0 && left.length >= 3 && across > 1)
      cut(left.slice(3), [{ items: left.slice(0, 3), beside: true }]);
    for (let n = 1; n <= Math.min(across, left.length); n++)
      cut(left.slice(n), [...rows, { items: left.slice(0, n), beside: false }]);
  };
  cut(items, []);
  return best;
}

/** The period's spending as tiles, one for each category, with the figures of the card above them. */
export function spendBlocks(
  current: Pick<PeriodComparison['current'], 'incomeMinor' | 'expenseMinor' | 'categoryBreakdown'>,
  dueMinor: number,
  width: number,
  /** The phone's text size: a tile's name and figure need more room as it grows. */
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
  const small = parts.filter((p) => p.amountMinor < gross * SMALL).length;
  const named = small > 1 ? parts.length - small : parts.length;
  const keep = named <= MAX_TILES && named === parts.length ? named : Math.min(named, MAX_TILES - 1);
  if (keep < parts.length) {
    const rest = parts.splice(keep);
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

  const height = blockHeight(parts.length, width, scale);
  const tiles: SpendBlockTile[] = mosaic(
    parts.map((p) => ({ ...p, weight: p.amountMinor })),
    { x: 0, y: 0, w: width, h: height },
    scale
  ).map(({ weight: _weight, ...tile }) => tile);
  return {
    tiles,
    height,
    income,
    spent,
    due,
    left: income - spent - due,
    refunds: Math.max(0, gross - spent),
  };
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
