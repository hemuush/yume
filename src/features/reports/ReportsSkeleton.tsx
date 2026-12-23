import { View, StyleSheet } from 'react-native';
import { Skeleton } from '@/components/Skeleton';
import { useContentWidth } from '@/components/ColumnFrame';
import { themedStyles } from '@/theme/themedStyles';
import { SCREEN } from '@/components/screenStyles';
import { theme } from '@/constants/theme';

const CARD_H = 143;
const BLOCK_H = 300;
const TRENDS_H = 330;
const CATEGORIES_H = 186;

/** A few chart-sized placeholders avoid an animation per calendar cell. */
export function ReportsSkeleton({
  tab = 'days',
  inline = false,
}: { tab?: 'days' | 'cats' | 'trends'; inline?: boolean } = {}) {
  const width = Math.max(0, useContentWidth() - 2 * SCREEN.gutter);
  return (
    <View style={[styles.wrap, !inline && styles.inset]} accessibilityLabel="Loading report">
      <Skeleton width={width} height={tab === 'trends' ? TRENDS_H : CARD_H} radius={24} />
      {tab === 'days' && <Skeleton width={width} height={BLOCK_H} radius={theme.radius.xl} />}
      <Skeleton width={width} height={CATEGORIES_H} radius={theme.radius.xl} />
    </View>
  );
}
const styles = themedStyles(() =>
  StyleSheet.create({
    wrap: { gap: 10 },
    inset: { paddingHorizontal: SCREEN.gutter, paddingTop: theme.layout.screenTopGap },
  })
);
