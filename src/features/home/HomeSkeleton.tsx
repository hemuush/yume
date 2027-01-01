import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { Section } from '@/components/Section';
import { SECTION_TITLE } from '@/constants/textStyles';
import { Skeleton } from '@/components/Skeleton';
import { useContentWidth } from '@/components/ColumnFrame';
import { useStacked } from '@/hooks/useStacked';
import { styles as hero } from './hero.styles';
import { MonthDialSkeleton, useBalanceDialSize, useSideDialSize, MONTH_DIAL_SIZE } from './MonthDial';
import { homeRow } from './homeRow';
import { accountStyles } from './HomeAccounts';
import { legendStyles } from './HeroLegend';
import { HeroActionsSkeleton } from './HeroActions';
import { TodayRowSkeleton } from './TodayRow';
import { ROW_ICON } from '@/components/rowMetrics';
import { SCREEN, screenStyles } from '@/components/screenStyles';
import { themedStyles } from '@/theme/themedStyles';

/**
 * Matches the balance and breakdown while the overview loads.
 */
export function ThisMonthHeroSkeleton() {
  const innerWidth = Math.max(0, useContentWidth() - 2 * SCREEN.gutter);
  const stacked = useStacked();
  const balanceSize = useBalanceDialSize();
  const sideSize = useSideDialSize();
  const beside = !stacked && sideSize != null;
  const dialSize = stacked ? MONTH_DIAL_SIZE : beside ? sideSize : balanceSize;
  const figure = (
    <View style={styles.figure}>
      <Skeleton width={100} height={11} radius={4} />
      <Skeleton width={180} height={40} radius={10} />
      <Skeleton width={140} height={11} radius={4} />
    </View>
  );
  const dial = (
    <View style={[styles.dial, { height: dialSize }, beside && { width: dialSize }]}>
      <MonthDialSkeleton size={dialSize} />
      {!stacked && <View style={[StyleSheet.absoluteFill, styles.inRing]}>{figure}</View>}
    </View>
  );
  const legend = (
    <View style={[legendStyles.list, stacked && legendStyles.listStacked, beside && legendStyles.column]}>
      {[0, 1, 2].map((i) => (
        <View
          key={i}
          style={[
            legendStyles.metric,
            stacked && legendStyles.metricStacked,
            beside && legendStyles.metricColumn,
          ]}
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
  );
  return (
    <>
      <View style={hero.card}>
        <View style={hero.bar}>
          <View style={styles.stepSlot} />
          <Skeleton width={Math.min(140, innerWidth)} height={11} radius={4} />
          <View style={styles.stepSlot} />
        </View>
        <View style={hero.body}>
          {stacked && figure}
          <View style={[hero.dialTop, beside && hero.dialBeside]}>
            {beside && legend}
            {dial}
          </View>
        </View>
        <View style={hero.panel}>
          {!beside && <View style={hero.panelFigures}>{legend}</View>}
          {!beside && <View style={hero.panelRule} />}
          <View style={[hero.linkRow, styles.links]}>
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} width={Math.min(60, innerWidth / 5)} height={13} radius={4} />
            ))}
          </View>
        </View>
      </View>
      <HeroActionsSkeleton />
      <View style={hero.card}>
        <TodayRowSkeleton />
      </View>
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
    <View style={screenStyles.card}>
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
    dial: { alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
    heading: { flex: 1, minWidth: 0, gap: 1 },
    headingLine: { height: 17, justifyContent: 'center' },
    stepSlot: { width: 44, height: 44 },
    inRing: { alignItems: 'center', justifyContent: 'center' },
    links: { minHeight: 44, alignItems: 'center', justifyContent: 'space-around' },
    figure: { alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 8 },
    label: { height: 18, justifyContent: 'center' },
    amount: { height: 22, justifyContent: 'center' },
    lines: { gap: 6 },
    // As tall as a name over its balance.
    accountLines: { height: 40, justifyContent: 'space-around' },
  })
);
