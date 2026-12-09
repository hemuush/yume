import { View } from 'react-native';
import { Skeleton } from '@/components/Skeleton';
import { useContentWidth } from '@/components/ColumnFrame';
import { useStacked } from '@/hooks/useStacked';
import { styles as hero } from './hero.styles';
import { BALANCE_DIAL_SIZE, MONTH_DIAL_SIZE } from './MonthDial';
import { HeroActionsSkeleton } from './HeroActions';
import { QuickIcons } from './QuickIcons';

export { CardRowsSkeleton } from '@/components/ListSkeleton';

/**
 * Matches the balance and breakdown while the overview loads.
 */
export function ThisMonthHeroSkeleton() {
  const innerWidth = Math.max(0, useContentWidth() - 94);
  const stacked = useStacked();
  const dialSize = stacked ? MONTH_DIAL_SIZE : BALANCE_DIAL_SIZE;
  return (
    <>
      <View style={hero.card}>
        <View style={hero.bar}>
          <Skeleton width={78} height={14} radius={4} />
          <Skeleton width={96} height={44} radius={22} />
        </View>
        <View style={hero.body}>
          <View style={[hero.dialTop, stacked && hero.dialTopStacked]}>
            {stacked && (
              <View style={[hero.balanceValue, hero.figureValue]}>
                <Skeleton width={Math.min(100, innerWidth)} height={14} radius={4} />
                <Skeleton width={Math.min(130, innerWidth)} height={42} radius={8} />
              </View>
            )}
            <View style={styles.dial}>
              <Skeleton width={dialSize} height={dialSize} radius={dialSize / 2} />
            </View>
            <View style={[styles.metrics, stacked && styles.metricsStacked]}>
              {[0, 1, 2].map((i) => (
                <View key={i} style={[styles.metric, stacked && styles.metricStacked]}>
                  <Skeleton width={46} height={12} radius={4} />
                  <Skeleton width={65} height={17} radius={4} />
                </View>
              ))}
            </View>
          </View>
          <View style={styles.allowanceRow}>
            <Skeleton width={Math.min(130, innerWidth * 0.56)} height={36} radius={8} />
            <Skeleton width={Math.min(72, innerWidth * 0.34)} height={36} radius={18} />
          </View>
          <View style={[hero.linkRow, styles.links]}>
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} width={Math.min(65, innerWidth / 4)} height={14} />
            ))}
          </View>
        </View>
      </View>
      <HeroActionsSkeleton />
      <QuickIcons loading />
    </>
  );
}

export function AccountTilesSkeleton() {
  return (
    <View style={styles.accountTiles}>
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} width={148} height={76} radius={22} />
      ))}
    </View>
  );
}

const styles = {
  dial: { alignSelf: 'center' },
  metric: { gap: 4, minHeight: 48, justifyContent: 'center' },
  metricStacked: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  metrics: { flexGrow: 1, paddingHorizontal: 8 },
  metricsStacked: { flexGrow: 0, paddingHorizontal: 4 },
  allowanceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 48,
  },
  links: { minHeight: 44, alignItems: 'center' },
  accountTiles: { marginHorizontal: 16, flexDirection: 'row', gap: 8, overflow: 'hidden' },
} as const;
