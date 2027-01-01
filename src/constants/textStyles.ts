import { TextStyle } from 'react-native';
import { theme } from './theme';

import { themedValue } from '@/theme/themedStyles';
/**
 * The app's shared text roles, so a heading or label looks the same on every screen. Spread one into a
 * style and add only placement (margins, alignment, a colour where it carries meaning).
 */

/**
 * A section heading above a list: Home's "Upcoming", Categories' groups. Plain words in the ink: it names the block, the
 * block's own line under it says how much.
 */
export const SECTION_TITLE = themedValue<TextStyle>(() => ({
  fontFamily: theme.font.bodyBold,
  fontSize: 15,
  lineHeight: 20,
  color: theme.colors.textPrimary,
}));

/** The gap above a section heading, and below it before its card. */
export const SECTION_GAP = { top: 28, bottom: 10 } as const;

/**
 * A small quiet label: a figure's caption ("Spent", "You owe"), a divider inside a list ("Paused", "Closed"), a group of
 * settings rows.
 */
export const EYEBROW = themedValue<TextStyle>(() => ({
  fontFamily: theme.font.bodyMedium,
  fontSize: 12,
  color: theme.colors.textMuted,
}));

/** A form field's label, above its input (FormInput, DateField, pickers). */
export const FIELD_LABEL = themedValue<TextStyle>(() => ({
  fontSize: 12,
  fontFamily: theme.font.bodyMedium,
  letterSpacing: 0,
  color: theme.colors.textSecondary,
}));

/**
 * The words of a plain link ("See all", "More options", "Show full week"): a tap that opens something or shows more, with
 * no pill round it. In the links' blue and never heavier than the title it stands beside.
 */
export const LINK = themedValue<TextStyle>(() => ({
  fontFamily: theme.font.bodyMedium,
  fontSize: 13,
  lineHeight: 18,
  color: theme.colors.link,
}));

/** The quiet words above a screen's main figure ("Left after bills"). */
export const FIGURE_LABEL = themedValue<TextStyle>(() => ({
  fontFamily: theme.font.body,
  fontSize: 13,
  lineHeight: 18,
  textAlign: 'center',
  color: theme.colors.textSecondary,
}));

/** The label over (or, at large text, beside) one of a few small figures in a row: "Spent", "EMIs a month". */
export const FACT_LABEL = themedValue<TextStyle>(() => ({
  fontFamily: theme.font.body,
  fontSize: 12,
  lineHeight: 17,
  textAlign: 'center',
  color: theme.colors.textSecondary,
}));

/** One of a few small figures in a row, under its `FACT_LABEL`. */
export const FACT_VALUE = themedValue<TextStyle>(() => ({
  fontFamily: theme.font.bodyMedium,
  fontSize: 17,
  lineHeight: 23,
  fontVariant: ['tabular-nums'],
  color: theme.colors.textPrimary,
}));

/** A screen's one large figure: regular weight, shrinking to fit on one line (`adjustsFontSizeToFit`). */
export const FIGURE = themedValue<TextStyle>(() => ({
  fontFamily: theme.font.body,
  fontSize: 46,
  lineHeight: 56,
  letterSpacing: -1.2,
  textAlign: 'center',
  fontVariant: ['tabular-nums'],
  color: theme.colors.textPrimary,
}));

/** The one line under the figure. */
export const FIGURE_SUB = themedValue<TextStyle>(() => ({
  fontFamily: theme.font.body,
  fontSize: 13,
  lineHeight: 19,
  textAlign: 'center',
  color: theme.colors.textSecondary,
}));
