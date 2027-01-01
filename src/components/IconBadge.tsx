import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';
import { ROW_ICON } from './rowMetrics';

/**
 * A badge's colour: the pale sky of a plain one, mint, amber or coral where the row says good, look here or careful, and
 * lavender for a group of settings.
 */
export type BadgeTone = 'plain' | 'good' | 'warn' | 'bad' | 'lavender';

/** The colour of the icon drawn on a badge of this tone. */
export function badgeInk(tone: BadgeTone = 'plain'): string {
  return {
    plain: theme.colors.link,
    good: theme.colors.incomeText,
    warn: theme.colors.warnInk,
    bad: theme.colors.expenseText,
    lavender: theme.colors.accentInk,
  }[tone];
}

/** The round badge an icon stands on, at the start of a row or over a tile's words. `fill` is a category's own tint. */
export function IconBadge({
  children,
  tone = 'plain',
  fill,
  size = ROW_ICON,
  style,
}: {
  children: ReactNode;
  tone?: BadgeTone;
  fill?: string;
  size?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View
      style={[
        styles.badge,
        styles[tone],
        { width: size, height: size, borderRadius: size / 2 },
        !!fill && { backgroundColor: fill },
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    badge: { flexShrink: 0, alignItems: 'center', justifyContent: 'center' },
    plain: { backgroundColor: theme.colors.primaryTint },
    good: { backgroundColor: theme.colors.incomeTint },
    warn: { backgroundColor: theme.colors.goldTint },
    bad: { backgroundColor: theme.colors.expenseTint },
    lavender: { backgroundColor: theme.colors.accentTint },
  })
);
