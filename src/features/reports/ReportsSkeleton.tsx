import { View, StyleSheet } from 'react-native';
import { Skeleton } from '@/components/Skeleton';
import { useContentWidth } from '@/components/ColumnFrame';
import { themedStyles } from '@/theme/themedStyles';
import { SCREEN } from '@/components/screenStyles';
import { theme } from '@/constants/theme';

const TILE_H = 96;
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
        <View style={styles.tiles}>
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} width={(width - 8) / 2} height={TILE_H} radius={theme.radius.xl} />
          ))}
        </View>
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
    tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    inset: { paddingHorizontal: SCREEN.gutter, paddingTop: theme.layout.screenTopGap },
  })
);
