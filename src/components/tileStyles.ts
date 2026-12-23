import { StyleSheet } from 'react-native';
import { theme } from '@/constants/theme';
import { homeInk } from '@/features/home/homeInk';
import { themedStyles } from '@/theme/themedStyles';

/** The space between the tiles of one block, and between its rows. */
export const TILE_GAP = 3.5;

/**
 * The compact tile: the icon and one figure on its first line, then the name, the amount and one short note, each on
 * one line. `...Big` is the size of one that needs a look, with its name beside the icon and a button at the bottom right.
 */
export const tileStyles = themedStyles(() =>
  StyleSheet.create({
    tile: {
      flexGrow: 1,
      minWidth: 0,
      minHeight: 88,
      gap: 6,
      paddingHorizontal: 10,
      paddingVertical: 9,
      borderRadius: 14,
      overflow: 'hidden',
      justifyContent: 'space-between',
    },
    top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
    name: { fontFamily: theme.font.bodyMedium, fontSize: 12, lineHeight: 15, color: homeInk.text },
    nameBig: { flex: 1, fontFamily: theme.font.bodyMedium, fontSize: 13, lineHeight: 18 },
    amount: {
      fontFamily: theme.font.bodyBold,
      fontSize: 15,
      lineHeight: 18,
      color: homeInk.text,
      fontVariant: ['tabular-nums'],
    },
    amountBig: { fontFamily: theme.font.bodyBold, fontSize: 17, lineHeight: 20, letterSpacing: -0.3 },
    suffix: { fontFamily: theme.font.body, fontSize: 12, letterSpacing: 0, color: homeInk.text },
    note: { flexShrink: 1, fontFamily: theme.font.body, fontSize: 12, lineHeight: 15, color: homeInk.text },
    figure: {
      fontFamily: theme.font.bodyBold,
      fontSize: 12,
      lineHeight: 15,
      color: homeInk.text,
      fontVariant: ['tabular-nums'],
    },
    chip: {
      position: 'absolute',
      bottom: 6,
      right: 6,
      minHeight: 28,
      justifyContent: 'center',
      paddingHorizontal: 9,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.colors.glass,
    },
    chipText: {
      fontFamily: theme.font.bodyBold,
      fontSize: 12,
      color: homeInk.link,
      fontVariant: ['tabular-nums'],
    },
  })
);
