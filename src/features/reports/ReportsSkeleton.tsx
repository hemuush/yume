import { View, StyleSheet } from 'react-native';
import { Skeleton } from '@/components/Skeleton';
import { useContentWidth } from '@/components/ColumnFrame';
import { themedStyles } from '@/theme/themedStyles';
import { SCREEN } from '@/components/screenStyles';
import { theme } from '@/constants/theme';

const CHART_H = 114;
const CATEGORIES_H = 160;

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
      <View style={styles.figure}>
        <Skeleton width={120} height={10} radius={5} />
        <Skeleton width={200} height={36} radius={10} />
        <Skeleton width={140} height={10} radius={5} />
      </View>
      <Skeleton width={width} height={CHART_H} radius={10} />
      <Skeleton width={width} height={CATEGORIES_H} radius={10} />
    </View>
  );
}
const styles = themedStyles(() =>
  StyleSheet.create({
    wrap: { gap: 16 },
    figure: { alignItems: 'center', gap: 12, paddingVertical: 20 },
    inset: { paddingHorizontal: SCREEN.gutter, paddingTop: theme.layout.screenTopGap },
  })
);
