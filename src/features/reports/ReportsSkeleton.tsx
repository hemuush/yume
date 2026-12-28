import { View, StyleSheet } from 'react-native';
import { Skeleton } from '@/components/Skeleton';
import { useContentWidth } from '@/components/ColumnFrame';
import { themedStyles } from '@/theme/themedStyles';
import { SCREEN } from '@/components/screenStyles';
import { theme } from '@/constants/theme';

const CHART_H = 216;
const CATEGORIES_H = 186;

/** A few chart-sized placeholders avoid an animation per calendar cell. */
export function ReportsSkeleton({ inline = false }: { inline?: boolean }) {
  const width = Math.max(0, useContentWidth() - 2 * SCREEN.gutter);
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Loading report"
      style={[styles.wrap, !inline && styles.inset]}
    >
      <Skeleton width={width} height={CHART_H} radius={theme.radius.xl} />
      <Skeleton width={width} height={CATEGORIES_H} radius={theme.radius.xl} />
    </View>
  );
}
const styles = themedStyles(() =>
  StyleSheet.create({
    wrap: { gap: 8 },
    inset: { paddingHorizontal: SCREEN.gutter, paddingTop: theme.layout.screenTopGap },
  })
);
