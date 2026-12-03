import { View } from 'react-native';
import { Skeleton } from '@/components/Skeleton';
import { useContentWidth } from '@/components/ColumnFrame';
import { useStacked } from '@/hooks/useStacked';
import { styles as hero } from './hero.styles';
import { HeroActionsSkeleton } from './HeroActions';

export { CardRowsSkeleton } from '@/components/ListSkeleton';

/**
 * Matches the balance and breakdown while the overview loads.
 */
export function ThisMonthHeroSkeleton() {
  const innerWidth = Math.max(0, useContentWidth() - 94);
  const stacked = useStacked();
  const trendWidth = 68;
  const valueWidth = stacked ? innerWidth : Math.max(0, innerWidth - trendWidth - 8);
  return (
    <>
      <View style={hero.card}>
        <View style={hero.bar}>
          <Skeleton width={78} height={14} radius={4} />
          <Skeleton width={96} height={44} radius={22} />
        </View>
        <View style={hero.figure}>
          <View style={[hero.figureTop, stacked && hero.figureTopStacked]}>
            <View style={[hero.figureValue, styles.figure]}>
              <Skeleton width={Math.min(130, valueWidth)} height={38} radius={8} />
              <Skeleton width={Math.min(100, valueWidth)} height={14} radius={4} />
            </View>
            <View style={[hero.trendChip, stacked && hero.trendChipStacked]}>
              <Skeleton width={trendWidth} height={32} radius={16} />
            </View>
          </View>
          <View style={styles.allowance}>
            <View style={styles.allowanceRow}>
              <Skeleton width={Math.min(110, innerWidth * 0.56)} height={17} radius={4} />
              <Skeleton width={Math.min(62, innerWidth * 0.34)} height={13} radius={4} />
            </View>
            <Skeleton width={innerWidth} height={4} radius={2} />
            <Skeleton width={Math.min(152, innerWidth)} height={14} radius={4} />
          </View>
        </View>
        <View style={[styles.row, stacked && styles.stacked]}>
          {[0, 1].map((i) => (
            <View key={i} style={styles.figure}>
              <Skeleton width={46} height={12} radius={4} />
              <Skeleton width={72} height={17} radius={4} />
            </View>
          ))}
        </View>
      </View>
      <HeroActionsSkeleton />
    </>
  );
}

export function AccountTilesSkeleton() {
  return (
    <View style={styles.accountTiles}>
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} width={148} height={60} radius={22} />
      ))}
    </View>
  );
}

const styles = {
  figure: { gap: 4 },
  allowance: { gap: 4 },
  allowanceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  // The loaded card ends on its legend now, with the same room under it as its body leaves.
  row: { flexDirection: 'row', gap: 18, paddingTop: 8, paddingBottom: 14 },
  stacked: { flexDirection: 'column', gap: 8 },
  accountTiles: { marginHorizontal: 16, flexDirection: 'row', gap: 8, overflow: 'hidden' },
} as const;
