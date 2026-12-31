import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { Section } from '@/components/Section';
import { SECTION_TITLE } from '@/constants/textStyles';
import { Skeleton } from '@/components/Skeleton';
import { useContentWidth } from '@/components/ColumnFrame';
import { useStacked } from '@/hooks/useStacked';
import { styles as hero } from './hero.styles';
import { useBalanceDialSize, MONTH_DIAL_SIZE } from './MonthDial';
import { HOME_MARK, homeRow } from './homeRow';
import { legendStyles } from './HeroLegend';
import { HeroActionsSkeleton } from './HeroActions';
import { TodayRowSkeleton } from './TodayRow';
import { SCREEN } from '@/components/screenStyles';
import { themedStyles } from '@/theme/themedStyles';

/**
 * Matches the balance and breakdown while the overview loads.
 */
export function ThisMonthHeroSkeleton() {
  const innerWidth = Math.max(0, useContentWidth() - 2 * SCREEN.gutter);
  const stacked = useStacked();
  const balanceSize = useBalanceDialSize();
  const dialSize = stacked ? MONTH_DIAL_SIZE : balanceSize;
  const figure = (
    <View style={styles.figure}>
      <Skeleton width={100} height={11} radius={4} />
      <Skeleton width={180} height={40} radius={10} />
      <Skeleton width={140} height={11} radius={4} />
    </View>
  );
  return (
    <>
      <View style={hero.card}>
        <View style={hero.bar}>
          <View style={styles.stepSlot} />
          <Skeleton width={Math.min(170, innerWidth)} height={11} radius={4} />
          <View style={styles.stepSlot} />
        </View>
        <View style={hero.body}>
          {stacked && figure}
          {/* The ring’s own room, empty: it draws itself in when the figures arrive. */}
          <View style={[styles.dial, { height: dialSize }]}>{!stacked && figure}</View>
          <View style={[legendStyles.list, stacked && legendStyles.listStacked]}>
            {[0, 1, 2].map((i) => (
              <View key={i} style={[legendStyles.metric, stacked && legendStyles.metricStacked]}>
                <Skeleton width={46} height={11} radius={4} />
                <Skeleton width={65} height={17} radius={4} />
              </View>
            ))}
          </View>
        </View>
        <View style={[hero.linkRow, styles.links]}>
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} width={Math.min(60, innerWidth / 5)} height={13} radius={4} />
          ))}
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

/** Two rows as Upcoming and the accounts draw them, while they load. */
export function HomeRowsSkeleton({ rows = 2 }: { rows?: number }) {
  return (
    <View style={styles.rows}>
      {Array.from({ length: rows }, (_, i) => (
        <View key={i}>
          {i > 0 && <View style={homeRow.divider} />}
          <View style={homeRow.row}>
            <Skeleton width={HOME_MARK} height={HOME_MARK} circle />
            <View style={[homeRow.copy, styles.lines]}>
              <Skeleton width={130} height={13} radius={4} />
              <Skeleton width={80} height={10} radius={4} />
            </View>
            <Skeleton width={64} height={13} radius={4} />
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
    links: { minHeight: 44, alignItems: 'center' },
    figure: { alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 8 },
    rows: { marginHorizontal: SCREEN.gutter },
    lines: { gap: 6 },
  })
);
