/**
 * How every list row of the app starts: a round badge with a line icon in it, a gap, then the words.
 * Rows space the two with `columnGap`: `themedStyles` tightens `gap`, which would move the words off this column.
 */
export const ROW_ICON = 36;
export const ROW_GLYPH = 18;
export const ROW_GAP = 12;
/** Where the words start, and the rule between two rows with them. */
export const ROW_TEXT = ROW_ICON + ROW_GAP;
