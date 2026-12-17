import { View } from 'react-native';
import { Skeleton } from '@/components/Skeleton';
import { useContentWidth } from '@/components/ColumnFrame';
import { useStacked } from '@/hooks/useStacked';
import { styles as hero } from './hero.styles';
import { BALANCE_DIAL_SIZE, MONTH_DIAL_SIZE } from './MonthDial';
import { HeroActionsSkeleton } from './HeroActions';

export { CardRowsSkeleton } from '@/components/ListSkeleton';

/**
 * Matches the balance and breakdown while the overview loads.
 */
export function ThisMonthHeroSkeleton() {
  const innerWidth = Math.max(0, useContentWidth() - 94);
  const stacked = useStacked();
  const beside = !useStacked('early');
  const dialSize = stacked ? MONTH_DIAL_SIZE : BALANCE_DIAL_SIZE;
  const metrics = (
    <View style={[styles.metrics, beside && styles.sideList, stacked && styles.metricsStacked]}>
      {[0, 1, 2].map((i) => (
        <View key={i} style={[styles.metric, beside && styles.sideMetric, stacked && styles.metricStacked]}>
          <Skeleton width={46} height={12} radius={4} />
          <Skeleton width={65} height={17} radius={4} />
        </View>
      ))}
    </View>
  );
  return (
    <>
      <View style={hero.card}>
        <View style={hero.bar}>
          <View style={styles.stepSlot} />
          <Skeleton width={Math.min(170, innerWidth)} height={16} radius={4} />
          <View style={styles.stepSlot} />
        </View>
        <View style={hero.body}>
          <View style={[hero.dialTop, beside && hero.dialInline, stacked && hero.dialTopStacked]}>
            {stacked && (
              <View style={[hero.balanceValue, hero.figureValue]}>
                <Skeleton width={Math.min(100, innerWidth)} height={14} radius={4} />
                <Skeleton width={Math.min(130, innerWidth)} height={42} radius={8} />
              </View>
            )}
            <View style={styles.dial}>
              <Skeleton width={dialSize} height={dialSize} radius={dialSize / 2} />
            </View>
            {beside && metrics}
          </View>
          {!beside && metrics}
        </View>
      </View>
      <View style={hero.card}>
        <View style={styles.todayCard} />
      </View>
      <HeroActionsSkeleton />
      <View style={hero.card}>
        <View style={[hero.linkRow, styles.links]}>
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} width={Math.min(60, innerWidth / 4)} height={14} />
          ))}
        </View>
      </View>
    </>
  );
}

export function AccountTilesSkeleton() {
  return (
    <View style={styles.accountTiles}>
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} width={148} height={112} radius={22} />
      ))}
    </View>
  );
}

const styles = {
  dial: { alignSelf: 'center' },
  stepSlot: { width: 44, height: 44 },
  todayCard: { height: 56, marginTop: 6, borderRadius: 22, backgroundColor: 'rgba(120,130,160,0.12)' },
  metric: { flex: 1, gap: 4, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  metricStacked: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  metrics: { flexDirection: 'row', marginTop: 6 },
  sideList: { flex: 1, flexDirection: 'column', marginTop: 0, gap: 6 },
  sideMetric: { flex: 0, minHeight: 54, alignItems: 'flex-start', paddingHorizontal: 8 },
  metricsStacked: { flexDirection: 'column', paddingHorizontal: 4 },
  links: { minHeight: 44, alignItems: 'center' },
  accountTiles: { marginHorizontal: 16, flexDirection: 'row', gap: 8, overflow: 'hidden' },
} as const;
