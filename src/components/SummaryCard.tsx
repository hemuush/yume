import { View, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import { groupedSurface, SCREEN } from '@/components/screenStyles';
import { theme } from '@/constants/theme';
import { themedStyles, themedValue } from '@/theme/themedStyles';

/**
 * The block a screen leads with and the block that holds its rows, both flat on the page, shared so every screen's
 * start on the same gutter.
 */

/** The summary a screen leads with: its figure and facts straight on the page. */
export function SummaryCard({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={[styles.frame, styles.card, style]}>{children}</View>;
}

/** One block holding related rows, separated by their own dividers. */
export function ListCard({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.frame, style]}>{children}</View>;
}

/** A short line of supporting text inside the card. */
export const summaryNote = themedValue(() => ({
  fontFamily: theme.font.body,
  fontSize: 12,
  lineHeight: 17,
  color: theme.colors.textSecondary,
}));

const styles = themedStyles(() =>
  StyleSheet.create({
    frame: {
      marginHorizontal: SCREEN.gutter,
      ...groupedSurface.frame,
    },
    card: {
      marginTop: theme.layout.screenTopGap,
      paddingVertical: 10,
      paddingHorizontal: SCREEN.rowInset,
      gap: 6,
      overflow: 'visible',
    },
  })
);
