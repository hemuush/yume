import { getScheme } from '@/theme/scheme';
import { hexToHsl, hslToHex, shade } from '@/lib/color';
import { PALETTES } from '@/theme/palette';
import { themedValue } from '@/theme/themedStyles';

type Pair = readonly [string, string];

interface Tone {
  fill: string;
  ink: string;
  bar: string;
}
export interface HomeTones {
  /** The month panel, from its top left corner to its foot. */
  panel: readonly [string, string, string];
  /** The pale band the marks of the ring stand on. */
  band: string;
  /** A light day and the heaviest day of the month; the days between are mixed from the two. */
  markLow: string;
  markHigh: string;
  /** A day still to come. */
  ahead: string;
  /** The line round the ring: the part of the month gone, and the rest of it. */
  gone: string;
  left: string;
  billDot: string;
  arrow: string;
  /** The empty part of a small bar. */
  bar: string;
  spent: Tone;
  saved: Tone;
  due: Tone;
  expense: Pair;
  income: Pair;
  transfer: Pair;
  /** Behind a bill due in the next days, and behind one that is late; `soonTile` is its date tile. */
  soon: Pair;
  late: Pair;
  soonTile: string;
  /** What is owed, on an account's own colour: deeper than the usual red, which is made for white. */
  owed: string;
}

const LIGHT: HomeTones = {
  panel: ['#D3E1FC', '#E9EEFC', '#F8FAFE'],
  band: 'rgba(255,255,255,0.72)',
  markLow: '#8DB4EC',
  markHigh: '#245797',
  ahead: '#A5B9D3',
  gone: '#3E77C2',
  left: '#C6D3EA',
  billDot: '#D99A2B',
  arrow: '#FFFFFF',
  bar: '#E8EBF5',
  spent: { fill: '#D9E7FC', ink: PALETTES.light.link, bar: '#3E77C2' },
  saved: { fill: '#E1F2E9', ink: PALETTES.light.incomeText, bar: '#3D9278' },
  due: { fill: '#FBF0CE', ink: PALETTES.light.warnInk, bar: '#D99A2B' },
  expense: ['#FF927A', '#FA7050'],
  income: ['#E9FAF3', '#CFEFE2'],
  transfer: ['#EFF5FF', '#D3E3FB'],
  soon: ['#FBEBC6', '#FDF8EC'],
  late: ['#FBDDD6', '#FDF3F0'],
  soonTile: '#FFFFFF',
  owed: '#8F2023',
};
const DARK: HomeTones = {
  panel: ['#26344F', '#1E273A', '#1A1F2B'],
  band: 'rgba(255,255,255,0.045)',
  markLow: '#5F86C2',
  markHigh: '#C4DBFF',
  ahead: '#546583',
  gone: '#9EC5FC',
  left: '#3A465E',
  billDot: '#E1AF65',
  arrow: '#2A3346',
  bar: '#2F3645',
  spent: { fill: '#20334E', ink: PALETTES.dark.link, bar: '#9EC5FC' },
  saved: { fill: '#193732', ink: PALETTES.dark.incomeText, bar: '#79C9AF' },
  due: { fill: '#382F20', ink: PALETTES.dark.warnInk, bar: '#E1AF65' },
  expense: ['#FF9076', '#F56A4B'],
  income: ['#21473F', '#17332D'],
  transfer: ['#29405F', '#1D2F49'],
  soon: ['#3E3220', '#2A241C'],
  late: ['#47282B', '#2C2024'],
  soonTile: '#4C3C20',
  owed: '#FFC2BD',
};

/** Both modes' colours, for the contrast test. */
export const HOME_TONES = { light: LIGHT, dark: DARK } as const;
/** The colours only Home uses: its month panel, ring, figures, buttons and bills. */
export const homeTones = themedValue<HomeTones>(() => HOME_TONES[getScheme()]);

/** The colour between two hex colours, `t` from 0 to 1. */
export function mixHex(from: string, to: string, t: number): string {
  const at = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2]
    .map((i) =>
      Math.round(at(from, i) + (at(to, i) - at(from, i)) * t)
        .toString(16)
        .padStart(2, '0')
    )
    .join('')}`;
}

/**
 * A tile in a colour of its own: a soft slope of the hue, and a deep glyph that reads on it (light on the dark).
 * `paler` is a step lighter: the shortcuts, beside the accounts.
 */
export function hueWash(hue: string, paler = false): { slope: Pair; glyph: string } {
  const [h, s] = hexToHsl(hue);
  const slope: Pair =
    getScheme() === 'dark'
      ? paler
        ? [hslToHex(h, s * 0.45, 30), hslToHex(h, s * 0.42, 19)]
        : [hslToHex(h, s * 0.42, 25), hslToHex(h, s * 0.4, 16)]
      : paler
        ? [hslToHex(h, Math.min(95, s), 93), hslToHex(h, Math.min(90, s), 84)]
        : [hslToHex(h, Math.min(92, s), 91), hslToHex(h, Math.min(88, s), 82)];
  return { slope, glyph: shade(hue, 26, 12) };
}
