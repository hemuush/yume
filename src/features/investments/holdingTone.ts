import type { InvestmentKind } from '@/types';
import type { Holding } from '@/lib/portfolio';
import { theme } from '@/constants/theme';
import { hexToHsl, hexToRgba, hslToHex } from '@/lib/color';
import { getScheme } from '@/theme/scheme';

/** The picture of each kind of holding, on the ring, in the list and in the update form. */
export const KIND_ICON: Record<
  InvestmentKind,
  'bar-chart-2' | 'trending-up' | 'hexagon' | 'briefcase' | 'shield'
> = {
  mutual_fund: 'bar-chart-2',
  stocks: 'trending-up',
  gold: 'hexagon',
  fixed_deposit: 'briefcase',
  ppf_epf: 'shield',
  other: 'briefcase',
};

/** Each kind's own pastel, from the app's palette. */
const kindColor = (kind: InvestmentKind | null): string => {
  const c = theme.colors;
  switch (kind) {
    case 'mutual_fund':
      return c.flatBlue;
    case 'stocks':
      return c.splitPalette[4];
    case 'gold':
      return c.gold;
    case 'fixed_deposit':
      return c.accent;
    case 'ppf_epf':
      return c.flatMint;
    default:
      return c.splitPalette[5];
  }
};

/** How much paler or deeper the second, third... holding of one kind is, so two funds are told apart. */
const STEPS = [0, -9, 7, -16, 14];

export interface HoldingTone {
  /** The slice: money you put in. */
  fill: string;
  /** The end of the slice: what it earned. */
  earned: string;
  /** The picture on the slice. */
  onFill: string;
  /** The tile behind the picture in a list, and the picture on it. */
  tile: string;
  onTile: string;
  /** A chart line. */
  line: string;
}

function toneOf(kind: InvestmentKind | null, nth: number): HoldingTone {
  const [h, s, l0] = hexToHsl(kindColor(kind));
  const l = Math.max(56, Math.min(90, l0 + STEPS[nth % STEPS.length]));
  const at = (lightness: number, ds = 0) => hslToHex(h, Math.max(0, Math.min(100, s + ds)), lightness);
  if (getScheme() === 'dark') {
    const fill = at(Math.min(74, l - 8), -14);
    return {
      fill,
      earned: at(52, -40),
      onFill: at(16, -10),
      tile: hexToRgba(fill, 0.34),
      onTile: at(84),
      line: at(74, -8),
    };
  }
  // Yellow goes muddy when it loses as much colour as the others.
  const yellow = h > 40 && h < 60;
  return {
    fill: at(l),
    earned: at(l - (yellow ? 22 : 23), yellow ? -14 : -34),
    onFill: at(26, -4),
    tile: hexToRgba(at(l), 0.58),
    onTile: at(26, -4),
    line: at(40, -40),
  };
}

/** Holdings grouped by kind, the biggest kind and holding first: the order they go round the ring. */
export function ringOrder(holdings: Holding[]): Holding[] {
  const kindTotal = new Map<string, number>();
  const key = (h: Holding) => h.kind ?? 'unset';
  for (const h of holdings) kindTotal.set(key(h), (kindTotal.get(key(h)) ?? 0) + h.valueMinor);
  return [...holdings].sort(
    (a, b) =>
      kindTotal.get(key(b))! - kindTotal.get(key(a))! ||
      key(a).localeCompare(key(b)) ||
      b.valueMinor - a.valueMinor
  );
}

/** One tone for each holding, the same on the ring, in the list and on its own page. */
export function holdingTones(holdings: Holding[]): Map<string, HoldingTone> {
  const seen = new Map<string, number>();
  return new Map(
    ringOrder(holdings).map((h) => {
      const key = h.kind ?? 'unset';
      const nth = seen.get(key) ?? 0;
      seen.set(key, nth + 1);
      return [h.id, toneOf(h.kind, nth)];
    })
  );
}
