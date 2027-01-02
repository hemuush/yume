import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { Section } from '@/components/Section';
import { SECTION_TITLE } from '@/constants/textStyles';
import { Skeleton } from '@/components/Skeleton';
import { useContentWidth } from '@/components/ColumnFrame';
import { useStacked } from '@/hooks/useStacked';
import { styles as hero } from './hero.styles';
import { homeRow } from './homeRow';
import { accountStyles } from './HomeAccounts';
import { legendStyles } from './HeroLegend';
import { HeroActionsSkeleton } from './HeroActions';
import { ROW_ICON } from '@/components/rowMetrics';
import { SCREEN, screenStyles } from '@/components/screenStyles';
import { themedStyles } from '@/theme/themedStyles';
import { theme } from '@/constants/theme';

/**
 * Matches the top of Home while it loads: the headline at the left, the three figures at the right, then the entry
 * buttons.
 */
export function ThisMonthHeroSkeleton() {
  const innerWidth = Math.max(0, useContentWidth() - 2 * SCREEN.gutter);
  const stacked = useStacked();
  return (
    <>
      <View style={[hero.split, stacked && hero.splitStacked]}>
        <View style={[hero.figure, stacked && hero.figureStacked, styles.figure, !stacked && styles.beside]}>
          <Skeleton width={100} height={11} radius={4} />
          <Skeleton width={Math.min(170, innerWidth / 2)} height={44} radius={10} />
          <Skeleton width={Math.min(150, innerWidth / 2)} height={11} radius={4} />
          <View style={styles.links}>
            <Skeleton width={Math.min(100, innerWidth / 3)} height={13} radius={4} />
          </View>
        </View>
        <View style={[stacked ? legendStyles.list : hero.side]}>
          {[0, 1, 2].map((i) => (
            <View
              key={i}
              style={[legendStyles.metric, stacked ? legendStyles.metricStacked : styles.sideMetric]}
            >
              <View style={styles.label}>
                <Skeleton width={46} height={11} radius={4} />
              </View>
              <View style={styles.amount}>
                <Skeleton width={65} height={15} radius={4} />
              </View>
            </View>
          ))}
        </View>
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

/** The first payment as Upcoming draws it, while it loads. */
export function UpcomingSkeleton() {
  return (
    <View style={[screenStyles.card, styles.round]}>
      <View style={homeRow.row}>
        <Skeleton width={ROW_ICON} height={ROW_ICON} circle />
        <View style={[homeRow.copy, styles.lines]}>
          <Skeleton width={130} height={13} radius={4} />
          <Skeleton width={80} height={10} radius={4} />
        </View>
        <Skeleton width={64} height={13} radius={4} />
      </View>
    </View>
  );
}

/** Activity's tile while it loads: the week's line, its seven days and the latest entries. */
export function ActivitySkeleton() {
  return (
    <View style={[screenStyles.card, styles.round]}>
      <View style={styles.week}>
        <Skeleton width={190} height={13} radius={4} />
        <Skeleton width={0} height={52} radius={16} style={styles.chart} />
      </View>
      {[0, 1, 2].map((row) => (
        <View key={row} style={homeRow.row}>
          <Skeleton width={ROW_ICON} height={ROW_ICON} circle />
          <View style={[homeRow.copy, styles.lines]}>
            <Skeleton width={110} height={13} radius={4} />
            <Skeleton width={70} height={10} radius={4} />
          </View>
          <Skeleton width={54} height={13} radius={4} />
        </View>
      ))}
    </View>
  );
}

/** Two accounts as their tiles draw them, while they load. */
export function AccountsSkeleton() {
  const stacked = useStacked();
  return (
    <View style={[accountStyles.list, stacked ? accountStyles.stack : accountStyles.grid]}>
      {[0, 1].map((i) => (
        <View key={i} style={!stacked && [accountStyles.cell, i === 1 && accountStyles.cellRight]}>
          <View style={[homeRow.row, accountStyles.tile]}>
            <Skeleton width={ROW_ICON} height={ROW_ICON} circle />
            <View style={[homeRow.copy, styles.accountLines]}>
              <Skeleton width={74} height={11} radius={4} />
              <Skeleton width={62} height={14} radius={4} />
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    heading: { flex: 1, minWidth: 0, gap: 1 },
    round: { borderRadius: theme.radius.xl2 },
    chart: { width: '100%' },
    headingLine: { height: 17, justifyContent: 'center' },
    links: { minHeight: 44, justifyContent: 'center' },
    figure: { alignItems: 'center', gap: 10 },
    beside: { alignItems: 'flex-start' },
    sideMetric: { alignItems: 'flex-end' },
    label: { height: 18, justifyContent: 'center' },
    amount: { height: 22, justifyContent: 'center' },
    lines: { gap: 6 },
    week: { paddingTop: 10, paddingBottom: 12, gap: 14 },
    // As tall as a name over its balance.
    accountLines: { height: 40, justifyContent: 'space-around' },
  })
);
