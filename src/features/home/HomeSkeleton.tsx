import { View, StyleSheet } from 'react-native';
import { Skeleton } from '@/components/Skeleton';
import { useContentWidth } from '@/components/ColumnFrame';
import { useStacked } from '@/hooks/useStacked';
import { themedValue } from '@/theme/themedStyles';
import { MONTH, monthLayout, styles as hero } from './hero.styles';
import { MONTH_DIAL_SIZE } from './MonthDial';
import { useAccountTileWidth, TILE_GAP, TILE_HEIGHT } from './useAccountTileWidth';
import { HeroActionsSkeleton } from './HeroActions';

export { CardRowsSkeleton } from '@/components/ListSkeleton';

/** The month and the entry buttons, at their own sizes, while the overview loads. */
export function ThisMonthHeroSkeleton() {
  const layout = monthLayout(useContentWidth());
  const stacked = useStacked();
  const ring = stacked ? MONTH_DIAL_SIZE : layout.ring;
  return (
    <View>
      <View style={hero.month}>
        <View style={hero.bar}>
          <Skeleton width={104} height={16} radius={4} />
        </View>
        <View style={[hero.dialTop, !stacked && hero.dialInline]}>
          {stacked && <Skeleton width={130} height={44} radius={8} />}
          <View style={[styles.ring, { width: ring, height: ring }]}>
            <Skeleton width={ring * 0.62} height={ring * 0.62} radius={ring * 0.31} />
          </View>
          {!stacked && (
            <View style={styles.figures}>
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} width={84} height={34} radius={8} />
              ))}
            </View>
          )}
        </View>
        <View style={hero.links}>
          <View style={hero.link} />
        </View>
      </View>
      <View style={hero.rest}>
        <HeroActionsSkeleton />
      </View>
    </View>
  );
}

export function AccountTilesSkeleton() {
  const width = useAccountTileWidth();
  return (
    <View style={styles.accountTiles}>
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} width={width} height={TILE_HEIGHT} radius={22} />
      ))}
    </View>
  );
}

const styles = themedValue(() =>
  StyleSheet.create({
    ring: { alignItems: 'center', justifyContent: 'center' },
    figures: { gap: 20 },
    accountTiles: {
      marginHorizontal: MONTH.side,
      flexDirection: 'row',
      gap: TILE_GAP,
      overflow: 'hidden',
    },
  })
);
