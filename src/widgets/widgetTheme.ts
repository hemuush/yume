import { fixedShade, hexToRgba } from '@/lib/color';
import { BRAND } from '@/theme/brand';

/**
 * Colour/font tokens for widgets: a subset of `@/constants/theme` copied, not imported, so nothing can start
 * depending on what RemoteViews can't render (font objects, StyleSheet.create()). Hex values synced by hand.
 */
export const widgetColor = {
  // The light palette's text, edge and tray colours (palette.ts); widgetTheme.test.ts keeps the two the same.
  ink: '#182236',
  inkSoft: '#475268',
  textMuted: '#565F73',
  cream: '#FFFFFF',
  white: '#FFFFFF',
  borderSoft: '#D7DAE0',
  incomeText: '#15664A',
  expenseText: '#A72D2F',
  tray: '#E9EBEF',
  slice: { spent: '#F6A88E', saved: '#4FD09F', due: '#EDB02F', free: '#7DB9F2' },
  // Account hues, by type: the widget has no room for the word that says which kind it is.
  flatLime: '#E0F0A8',
  idGoldDeep: '#E0AC3F',
  idCoralDeep: '#FC7B5E',
} as const;

/**
 * Widget fonts, bundled via the config plugin's `fonts` array in app.json (file name minus extension is the
 * family): Fredoka headings, Archivo text, Archivo amounts, plus Material Community Icons.
 */
export const WIDGET_FONT = {
  rounded: 'Fredoka_600SemiBold',
  body: 'Archivo_400Regular',
  bodyMedium: 'Archivo_600SemiBold',
  amount: 'Archivo_600SemiBold',
  icons: 'MaterialCommunityIcons',
} as const;

/** Home's card corner (theme.radius.xl). */
export const WIDGET_RADIUS = 22;

/** Space for four 44dp category targets plus shell padding/border and three action rows. */
export const QUICK_ADD_LAYOUT = {
  minWidth: 208,
  minHeight: 184,
  padding: 12,
  actionHeight: 44,
  categoryHeight: 48,
} as const;

/**
 * Trusts a database colour (accent, account/category colour) to already be a valid `#rrggbb` hex, as every
 * writer only stores that shape; a type-level cast, not a runtime check.
 */
export function asWidgetColor(hex: string): `#${string}` {
  return hex as `#${string}`;
}

/**
 * A category's colour can come from a hand-edited backup as "teal" or "". Worked into a shade that is `#NaN…`, which the
 * phone's colour reader refuses, taking the widget down with it: such a colour is drawn as the logo's sky instead.
 */
const readable = (hex: string) =>
  /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(hex) ? hex : BRAND.primary;

/** A pale tint of a colour (widgets are light in both colour modes), for a tile or icon circle — the shade Home's account cards use. */
export function widgetTint(hex: string, lightness = 92): `#${string}` {
  return asWidgetColor(fixedShade(readable(hex), lightness));
}

/** A colour at partial opacity, the way Home's CategoryIcon tints its circle. */
export function widgetAlpha(hex: string, alpha: number): `rgba(${number}, ${number}, ${number}, ${number})` {
  return hexToRgba(readable(hex), alpha) as `rgba(${number}, ${number}, ${number}, ${number})`;
}

/** Same deep theme ink used by the app's buttons; safe in headless rendering. */
export function widgetInk(accent: string): `#${string}` {
  return asWidgetColor(fixedShade(accent, 16, -45));
}
