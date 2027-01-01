import { getPalette } from '@/theme/palette';
import { contrastRatio, darkBadge, readableShade, shade } from '@/lib/color';
import { getScheme } from '@/theme/scheme';

/** A category colour is stored as '#RGB' or '#RRGGBB' (the palette, or a backup's: anything else is not drawn as a tint). */
const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

/**
 * How a category looks on its icon tile: a pale wash of its own colour with the glyph in a readable shade of the same hue,
 * so Food, Travel and Rent are told apart at a glance in a list, not only in a chart. Every glyph has the same weight,
 * whatever its hue; in the dark the wash is a deep one, a step lighter than the card it stands on. Null for a colour that is not a hex value (the tile then stays neutral).
 */
type Tone = { fill: string; glyph: string } | null;

/** On paper no category is more saturated than this, so none shouts over the others. */
const CALM = 62;

/** In the dark a category's badge is as deep and as calm as the app's own sky one (the palette's `primaryTint`). */
const DEEP = { lightness: 21, saturation: 42 } as const;

/** What is already worked out, for the colour mode it was made in: a list draws the same few colours many times. */
let tones = new Map<string, Tone>();
let chartColors = new Map<string, string>();
let cachedScheme = getScheme();

function followScheme() {
  if (cachedScheme === getScheme()) return;
  tones = new Map();
  chartColors = new Map();
  cachedScheme = getScheme();
}

export function categoryTone(color: string | undefined): Tone {
  if (!color) return null;
  followScheme();
  let tone = tones.get(color);
  if (tone === undefined) {
    tone = HEX.test(color) ? makeTone(color) : null;
    tones.set(color, tone);
  }
  return tone;
}

function makeTone(color: string): Tone {
  if (getScheme() === 'dark') return darkBadge(color, DEEP.lightness, DEEP.saturation, 4.6);
  const fill = shade(color, 92);
  return { fill, glyph: readableShade(color, fill, 4.6, CALM) };
}

/** Preserve saved category colours, adjusting only marks that disappear against the chart track. */
export function chartColor(color: string): string {
  if (!HEX.test(color)) return color;
  followScheme();
  let mark = chartColors.get(color);
  if (mark === undefined) {
    mark = makeChartColor(color);
    chartColors.set(color, mark);
  }
  return mark;
}

function makeChartColor(color: string): string {
  const palette = getPalette();
  // Light bars sit on the page. Dark bars also need headroom for translucent history marks.
  if (getScheme() === 'light')
    return contrastRatio(color, palette.background) >= 3
      ? color
      : readableShade(color, palette.background, 3.05, CALM);
  return contrastRatio(color, palette.home.control) >= 4.5 ? color : shade(color, 20);
}
