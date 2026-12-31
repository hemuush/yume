import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { Section } from '@/components/Section';
import { SECTION_TITLE } from '@/constants/textStyles';
import { Skeleton } from '@/components/Skeleton';
import { useContentWidth } from '@/components/ColumnFrame';
import { useStacked } from '@/hooks/useStacked';
import { styles as hero } from './hero.styles';
import { useBalanceDialSize, MONTH_DIAL_SIZE } from './MonthDial';
import { useAccountTileWidth, TILE_GAP, TILE_HEIGHT } from './useAccountTileWidth';
import { legendStyles } from './HeroLegend';
import { HeroActionsSkeleton } from './HeroActions';
import { TodayRowSkeleton } from './TodayRow';
import { SCREEN } from '@/components/screenStyles';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';

export { CardRowsSkeleton } from '@/components/ListSkeleton';

/**
 * Matches the balance and breakdown while the overview loads.
 */
export function ThisMonthHeroSkeleton() {
  const innerWidth = Math.max(0, useContentWidth() - 94);
  const stacked = useStacked();
  const beside = !useStacked('early');
  const balanceSize = useBalanceDialSize();
  const dialSize = stacked ? MONTH_DIAL_SIZE : balanceSize;
  const metrics = (
    <View style={[legendStyles.list, beside && legendStyles.sideList, stacked && legendStyles.listStacked]}>
      {[0, 1, 2].map((i) => (
        <View
          key={i}
          style={[
            legendStyles.metric,
            beside && legendStyles.sideMetric,
            stacked && legendStyles.metricStacked,
          ]}
        >
          <Skeleton width={46} height={12} radius={4} />
          <Skeleton width={65} height={17} radius={4} />
        </View>
      ))}
    </View>
  );
  return (
    <>
      <View style={[hero.card, hero.surface]}>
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
        <View style={[hero.linkRow, styles.links]}>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} width={Math.min(60, innerWidth / 3)} height={14} />
          ))}
        </View>
        {/* With the balance in the ring the card ends under its links; otherwise this holds the place of "How it adds up",
            so the page does not move when the figures arrive. */}
        {stacked ? (
          <View style={hero.breakdown}>
            <Skeleton width={92} height={12} radius={4} />
          </View>
        ) : (
          <View style={hero.noBreakdown} />
        )}
      </View>
      <View style={hero.card}>
        <TodayRowSkeleton />
      </View>
      <HeroActionsSkeleton />
    </>
  );
}

/** A section as it looks while loading: its real title, and a bar where the line under it will be. */
export function HomeSectionSkeleton({
  title,
  lineWidth,
  children,
}: {
  title: string;
  lineWidth: number;
  children: React.ReactNode;
}) {
  return (
    <Section
      compact
      title={title}
      heading={
        <View style={styles.heading}>
          <Text style={SECTION_TITLE} accessibilityRole="header">
            {title}
          </Text>
          <View style={styles.headingLine}>
            <Skeleton width={lineWidth} height={13} radius={4} />
          </View>
        </View>
      }
    >
      {children}
    </Section>
  );
}

export function AccountTilesSkeleton() {
  const width = useAccountTileWidth();
  return (
    <View style={styles.accountTiles}>
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} width={width} height={TILE_HEIGHT} radius={theme.radius.xl} />
      ))}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    dial: { alignSelf: 'center' },
    heading: { flex: 1, minWidth: 0, gap: 1 },
    headingLine: { height: 17, justifyContent: 'center' },
    stepSlot: { width: 44, height: 44 },
    links: { minHeight: 44, alignItems: 'center' },
    accountTiles: {
      marginHorizontal: SCREEN.gutter,
      flexDirection: 'row',
      gap: TILE_GAP,
      overflow: 'hidden',
    },
  })
);
