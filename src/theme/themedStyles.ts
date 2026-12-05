import { getSchemeVersion } from './scheme';

/**
 * How compact the whole app is, in one place. Every `themedStyles` sheet (nearly all of them) is scaled as it is made:
 * text sizes and line heights by `text`, vertical paddings and margins and gaps by `space`. Heights that are touch targets (48 and
 * under) and sizes of icons, avatars and bars are left as drawn; text never goes under 11 sp.
 */
export const DENSITY = { text: 0.92, space: 0.85 } as const;

const TEXT_KEYS = new Set(['fontSize', 'lineHeight']);
// Vertical spacing and gaps only: the side gutters stay as drawn, so headings, cards and lists keep one left edge.
const SPACE_KEYS = new Set([
  'paddingVertical',
  'paddingTop',
  'paddingBottom',
  'marginVertical',
  'marginTop',
  'marginBottom',
  'gap',
  'rowGap',
]);

const half = (n: number) => Math.round(n * 2) / 2;

function densify<T extends object>(sheet: T): T {
  const out: Record<string, unknown> = {};
  for (const [name, style] of Object.entries(sheet)) {
    if (!style || typeof style !== 'object') {
      out[name] = style;
      continue;
    }
    const next: Record<string, unknown> = { ...(style as Record<string, unknown>) };
    for (const [key, value] of Object.entries(next)) {
      if (typeof value !== 'number') continue;
      if (TEXT_KEYS.has(key)) {
        next[key] = value <= 11 ? value : Math.max(11, half(value * DENSITY.text));
      } else if (SPACE_KEYS.has(key)) {
        next[key] = half(value * DENSITY.space);
      } else if (key === 'minHeight' && value > 48) {
        next[key] = Math.max(48, Math.round(value * DENSITY.space));
      }
    }
    out[name] = next;
  }
  return out as T;
}

/**
 * A style sheet that is made again when the mode changes. A module-level `StyleSheet.create({ color:
 * theme.colors.ink })` is evaluated once, when the file loads, so it would keep the mode it was loaded in; wrapped
 * in this it is evaluated again on the first access after each change of mode, and callers keep writing
 * `styles.row` as before. Within one mode every access returns the same objects (so memoized rows still compare
 * equal); the factory runs only when the mode has changed since the last access.
 *
 * Each style name is a plain getter property on an ordinary object, so spreading it, listing its keys, freezing it
 * or handing it to a library all work as they do on a normal object. (A `Proxy` was tried first and breaks when
 * something freezes it: React and react-native-web do.) The names come from the first run; a factory must return
 * the same names in every mode.
 */
export function themedStyles<T extends object>(factory: () => T): T {
  let cache = densify(factory());
  let madeFor = getSchemeVersion();
  const current = (): Record<PropertyKey, unknown> => {
    const now = getSchemeVersion();
    if (now !== madeFor) {
      cache = densify(factory());
      madeFor = now;
    }
    return cache as Record<PropertyKey, unknown>;
  };
  const sheet: Record<PropertyKey, unknown> = {};
  for (const key of Reflect.ownKeys(cache)) {
    Object.defineProperty(sheet, key, { enumerable: true, configurable: true, get: () => current()[key] });
  }
  return sheet as T;
}

/**
 * The same idea for a constant that is not a style sheet: a map of tone colours, a text style, a shadow. Written
 * as `themedValue(() => ({ ... theme.colors.x ... }))` it is evaluated again after a change of mode, so it never
 * keeps the colours of the mode it was loaded in. Use it for objects; for a list, build the list inside the
 * function that needs it.
 */
export const themedValue = themedStyles;
