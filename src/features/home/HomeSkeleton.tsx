import { View, StyleSheet } from 'react-native';
import { Skeleton } from '@/components/Skeleton';
import { useContentWidth } from '@/components/ColumnFrame';
import { useStacked } from '@/hooks/useStacked';
import { theme } from '@/constants/theme';
import { themedValue } from '@/theme/themedStyles';
import { PANEL, panelLayout, styles as hero } from './hero.styles';
import { MONTH_DIAL_SIZE } from './MonthDial';
import { useAccountTileWidth, TILE_GAP, TILE_HEIGHT } from './useAccountTileWidth';
import { HeroActionsSkeleton } from './HeroActions';
import { homeTones } from './homeTones';

export { CardRowsSkeleton } from '@/components/ListSkeleton';

/** The month panel and what follows it, at their own sizes, while the overview loads. */
export function ThisMonthHeroSkeleton() {
  const layout = panelLayout(useContentWidth());
  const stacked = useStacked();
  const ring = stacked ? MONTH_DIAL_SIZE : layout.ring;
  return (
    <View>
      <View style={[hero.panel, { backgroundColor: homeTones.panel[1] }]}>
        <View style={[hero.bar, styles.barCentre]}>
          <Skeleton width={Math.min(170, layout.inner)} height={16} radius={4} />
        </View>
        <View style={[hero.dialTop, !stacked && hero.dialInline]}>
          {stacked && <Skeleton width={130} height={44} radius={8} />}
          <Skeleton width={ring} height={ring} radius={ring / 2} />
          {!stacked && <Skeleton width={layout.figures} height={164} radius={14} />}
        </View>
        <View style={hero.breakdown} />
      </View>
      <View style={hero.rest}>
        <View style={styles.today} />
        <HeroActionsSkeleton />
        <View style={[hero.card, hero.linkRow, styles.links]} />
      </View>
    </View>
  );
}

export function AccountTilesSkeleton() {
  const width = useAccountTileWidth();
  return (
    <View style={styles.accountTiles}>
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} width={width} height={TILE_HEIGHT} radius={14} />
      ))}
    </View>
  );
}

const styles = themedValue(() =>
  StyleSheet.create({
    barCentre: { justifyContent: 'center' },
    today: {
      height: 52,
      marginHorizontal: PANEL.side,
      borderRadius: 14,
      backgroundColor: theme.colors.home.control,
    },
    links: { height: 44 },
    accountTiles: {
      marginHorizontal: PANEL.side,
      flexDirection: 'row',
      gap: TILE_GAP,
      overflow: 'hidden',
    },
  })
);
