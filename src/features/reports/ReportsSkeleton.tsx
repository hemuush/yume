import { View, StyleSheet } from 'react-native';
import { Skeleton } from '@/components/Skeleton';
import { useContentWidth } from '@/components/ColumnFrame';
import { themedStyles } from '@/theme/themedStyles';
import { SCREEN } from '@/components/screenStyles';
import { theme } from '@/constants/theme';

const TILE_H = 96;
const BLOCK_H = 392;
const TRENDS_H = 216;
const CATEGORIES_H = 186;

/** A few chart-sized placeholders avoid an animation per calendar cell. */
export function ReportsSkeleton({
  tab = 'days',
  inline = false,
}: { tab?: 'days' | 'cats' | 'trends'; inline?: boolean } = {}) {
  const width = Math.max(0, useContentWidth() - 2 * SCREEN.gutter);
  return (
    <View style={[styles.wrap, !inline && styles.inset]} accessibilityLabel="Loading report">
      {tab === 'days' ? (
        <>
          <View style={styles.figures}>
            <Skeleton width={110} height={44} radius={theme.radius.md} />
            <Skeleton width={110} height={44} radius={theme.radius.md} />
          </View>
          <Skeleton width={width} height={BLOCK_H} radius={theme.radius.xl} />
        </>
      ) : (
        <Skeleton width={width} height={tab === 'trends' ? TRENDS_H : TILE_H} radius={theme.radius.xl} />
      )}
      <Skeleton width={width} height={CATEGORIES_H} radius={theme.radius.xl} />
    </View>
  );
}
const styles = themedStyles(() =>
  StyleSheet.create({
    wrap: { gap: 8 },
    figures: { flexDirection: 'row', justifyContent: 'space-between' },
    inset: { paddingHorizontal: SCREEN.gutter, paddingTop: theme.layout.screenTopGap },
  })
);
