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

/** Scales one style's own numbers. Arrays (`fontVariant`, `transform`) and nested objects are kept as they are. */
function scaleStyle(style: Record<string, unknown>): Record<string, unknown> {
  const next: Record<string, unknown> = { ...style };
  for (const [key, value] of Object.entries(next)) {
    if (typeof value !== 'number') continue;
    if (TEXT_KEYS.has(key)) next[key] = value <= 11 ? value : Math.max(11, half(value * DENSITY.text));
    else if (SPACE_KEYS.has(key)) next[key] = half(value * DENSITY.space);
    else if (key === 'minHeight' && value > 48) next[key] = Math.max(48, Math.round(value * DENSITY.space));
  }
  return next;
}

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * A sheet is a map of styles (`StyleSheet.create`), but `themedValue` also holds a flat style (`SECTION_TITLE`), a map of
 * colours or any other object: each plain object inside is scaled, and a flat style's own numbers too. Anything that is
 * not a plain object (an array, a function, a string) passes through untouched, so no value ever changes its type.
 */
function densify<T extends object>(sheet: T): T {
  if (!isPlainObject(sheet)) return sheet;
  const out: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(sheet)) {
    if (isPlainObject(value)) out[name] = scaleStyle(value);
    else if (typeof value === 'number' && (TEXT_KEYS.has(name) || SPACE_KEYS.has(name))) {
      out[name] = scaleStyle({ [name]: value })[name];
    } else out[name] = value;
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
  return themed(factory, densify);
}

function themed<T extends object>(factory: () => T, prepare: (value: T) => T): T {
  let cache = prepare(factory());
  let madeFor = getSchemeVersion();
  const current = (): Record<PropertyKey, unknown> => {
    const now = getSchemeVersion();
    if (now !== madeFor) {
      cache = prepare(factory());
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
 * function that needs it. It is not scaled by `DENSITY`: a flat text style is spread into sheets that are scaled, so
 * scaling it here too would shrink it twice. A flat style used directly (`style={summaryFigure}`) is made with
 * `themedStyles` instead.
 */
export function themedValue<T extends object>(factory: () => T): T {
  return themed(factory, (value) => value);
}
