// Small pure colour-space helpers that derive matching light/dark shades of one hue (e.g. the user's accent)
// instead of unrelated fixed colours. Their only dependency is the colour mode, for `shade`.
import { getScheme } from '@/theme/scheme';

/** #RGB/#RRGGBB (with or without '#') to [h 0-360, s 0-100, l 0-100]. */
export function hexToHsl(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.replace(/./g, (c) => c + c) : clean;
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l * 100];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  switch (max) {
    case r:
      h = (g - b) / d + (g < b ? 6 : 0);
      break;
    case g:
      h = (b - r) / d + 2;
      break;
    default:
      h = (r - g) / d + 4;
  }
  return [h * 60, s * 100, l * 100];
}

/** [h 0-360, s 0-100, l 0-100] to '#RRGGBB'. */
export function hslToHex(h: number, s: number, l: number): string {
  const hh = (((h % 360) + 360) % 360) / 360;
  const ss = Math.max(0, Math.min(100, s)) / 100;
  const ll = Math.max(0, Math.min(100, l)) / 100;
  const toHex = (v: number) =>
    Math.round(v * 255)
      .toString(16)
      .padStart(2, '0');
  if (ss === 0) {
    const v = toHex(ll);
    return `#${v}${v}${v}`;
  }
  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  const q = ll < 0.5 ? ll * (1 + ss) : ll + ss - ll * ss;
  const p = 2 * ll - q;
  const r = hue2rgb(p, q, hh + 1 / 3);
  const g = hue2rgb(p, q, hh);
  const b = hue2rgb(p, q, hh - 1 / 3);
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * Same hue as `hex` (saturation optionally adjusted) at a new lightness: a lighter/darker version of that
 * colour. `saturationDelta` nudges saturation; deep shades read better slightly more saturated, not muddy.
 */
export function shade(hex: string, lightness: number, saturationDelta = 0): string {
  return fixedShade(hex, getScheme() === 'dark' ? darkLightness(lightness) : lightness, saturationDelta);
}

/** `shade` at exactly the lightness asked for in either colour mode: for surfaces that stay light (the widgets). */
export function fixedShade(hex: string, lightness: number, saturationDelta = 0): string {
  const [h, s] = hexToHsl(hex);
  return hslToHex(h, s + saturationDelta, lightness);
}

/**
 * The lightness a shade asked for in light mode, mirrored for dark mode: a pale tint (94) becomes a deep wash (about
 * 8), a deep icon or text shade (30) becomes a light one (70). Pairs written as "a tint with a deep shade on it" keep
 * their contrast, so the many tints derived from the accent follow the colour mode without a second set of numbers.
 */
function darkLightness(lightness: number): number {
  return Math.min(92, Math.max(8, 100 - lightness));
}

/**
 * The lightest shade of a hue that still reads on `on` at `ratio`. Every hue then weighs the same: one fixed lightness
 * leaves a blue near black beside a muddy yellow. `mostSaturated` calms a neon hue.
 */
export function readableShade(hex: string, on: string, ratio: number, mostSaturated = 100): string {
  const [h, s] = hexToHsl(hex);
  const calm = Math.min(s, mostSaturated);
  let lightness = 70;
  while (lightness > 0 && contrastRatio(hslToHex(h, calm, lightness), on) < ratio) lightness -= 1;
  return hslToHex(h, calm, lightness);
}

/**
 * A hue as a badge on a dark ground: a deep disc at one lightness and at most `mostSaturated`, so no colour is a brighter
 * or a darker spot than another, and the mark on it, the deepest shade from 74 up that reads at `ratio`.
 */
export function darkBadge(
  hex: string,
  lightness: number,
  mostSaturated: number,
  ratio: number
): { fill: string; glyph: string } {
  const [h, s] = hexToHsl(hex);
  const fill = hslToHex(h, Math.min(s, mostSaturated), lightness);
  let light = 74;
  while (light < 100 && contrastRatio(hslToHex(h, s, light), fill) < ratio) light += 1;
  return { fill, glyph: hslToHex(h, s, light) };
}

/** #RGB/#RRGGBB to an 'rgba(r, g, b, alpha)' string at the given alpha. */
export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.replace(/./g, (c) => c + c) : clean;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** WCAG contrast ratio for opaque sRGB hex colours. */
export function contrastRatio(a: string, b: string): number {
  const luminance = (hex: string) => {
    const clean = hex.replace('#', '');
    const full = clean.length === 3 ? clean.replace(/./g, (c) => c + c) : clean;
    const channels = [0, 2, 4].map((i) => {
      const value = parseInt(full.slice(i, i + 2), 16) / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  };
  const first = luminance(a),
    second = luminance(b);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

/**
 * A background nobody can see, for a rounded view that gets its real background only on some state (a picked day, a
 * ticked box, a pressed tint). On Android a view whose first background arrives after it was drawn shows square
 * corners; with this under it, the rounded background is there from the first draw and later colours keep the radius.
 * Halfway between the light page and the dark one, so neither shows it: black leaves a faint box on a near-white page.
 */
export const FIRST_FILL = 'rgba(128, 128, 128, 0.01)';
