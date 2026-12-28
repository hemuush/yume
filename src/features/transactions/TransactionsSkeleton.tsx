import { View, StyleSheet } from 'react-native';
import { Skeleton } from '@/components/Skeleton';
import { SCREEN, screenStyles } from '@/components/screenStyles';
import { themedStyles } from '@/theme/themedStyles';
import { theme } from '@/constants/theme';
import { WEEK_AREA } from './ActivityWeekStrip';
import { MARK, ROW_H, styles as timeline } from './TimelineDay.styles';
import { useStacked } from '@/hooks/useStacked';

const WEEK_DAYS = [0, 1, 2, 3, 4, 5, 6];
/** How many entries each placeholder day holds. */
const DAYS = [3, 2];

/**
 * Stands in for the page while the first `listTransactions` batch is loading. It is drawn from the same
 * measures as the real page (the Spent card, the filter row, then each day as Home's list card with its heading inside), so
 * when the data lands the page fills in rather than reflowing.
 */
export function TransactionsSkeleton({ scope = 'week' }: { scope?: 'week' | 'month' }) {
  const stacked = useStacked();
  const week = scope === 'week';
  return (
    <View>
      <View style={styles.strip}>
        <View style={[styles.stripRow, stacked && styles.stacked]}>
          <View style={styles.lead}>
            <Skeleton width={96} height={12} radius={4} />
            <Skeleton width={112} height={25} radius={6} />
          </View>
          <View style={styles.insights}>
            <Skeleton width={84} height={30} radius={15} />
          </View>
        </View>
        <View style={styles.comparison}>
          <Skeleton width={154} height={12} radius={4} />
        </View>
        {week ? (
          <View style={styles.week}>
            {WEEK_DAYS.map((day) => (
              <View key={day} style={styles.date}>
                <View style={styles.column}>
                  <Skeleton width={26} height={32 + ((day * 23) % 60)} radius={8} />
                </View>
                <Skeleton width={18} height={10} radius={4} style={styles.weekday} />
                <Skeleton width={24} height={24} radius={12} />
              </View>
            ))}
          </View>
        ) : (
          <View style={styles.month}>
            <Skeleton width={112} height={14} radius={5} />
          </View>
        )}
        {week && <Skeleton width={104} height={9} radius={4} style={styles.average} />}
      </View>

      <View style={styles.filters}>
        <Skeleton width={40} height={40} radius={20} />
        {[44, 62, 64, 84].map((w) => (
          <Skeleton key={w} width={w} height={40} radius={20} />
        ))}
      </View>

      {DAYS.map((rows, d) => (
        <View key={d} style={[styles.day, d === 0 && styles.firstDay]}>
          <View style={timeline.lane}>
            <View style={styles.head}>
              <Skeleton width={56} height={11} radius={4} />
              <Skeleton width={52} height={11} radius={4} />
            </View>
            {Array.from({ length: rows }, (_, i) => (
              <View key={i}>
                {i > 0 && <View style={timeline.separator} />}
                <View style={styles.row}>
                  <View style={styles.slot}>
                    <Skeleton width={MARK} height={MARK} radius={MARK / 2} />
                  </View>
                  <View style={styles.rowMid}>
                    <Skeleton width={d === 0 && i === 1 ? 96 : 128} height={13} radius={4} />
                    <Skeleton width={110} height={10} radius={3} style={{ marginTop: 6 }} />
                  </View>
                  <Skeleton width={58} height={13} radius={4} />
                </View>
              </View>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    strip: {
      marginHorizontal: SCREEN.gutter,
      marginTop: theme.layout.screenTopGap,
      borderRadius: theme.radius.xl,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      backgroundColor: theme.colors.home.surface,
      paddingHorizontal: 12,
      paddingTop: 12,
      paddingBottom: 4,
    },
    stripRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
    stacked: { flexDirection: 'column', alignItems: 'flex-start', gap: 0 },
    insights: { minHeight: 44, justifyContent: 'center' },
    lead: { minHeight: 52, justifyContent: 'center', gap: 7 },
    comparison: { minHeight: 18, justifyContent: 'center' },
    week: {
      flexDirection: 'row',
      gap: 2,
      marginTop: 6,
      paddingTop: 8,
    },
    date: { flex: 1, alignItems: 'center', paddingBottom: 4 },
    // The weekday's 14 dp line and the 6 dp above it.
    weekday: { marginTop: 8, marginBottom: 2 },
    // The daily average's line under the columns.
    average: { alignSelf: 'center', marginTop: 4, marginBottom: 2 },
    column: { height: WEEK_AREA, justifyContent: 'flex-end' },
    month: { marginTop: 4, minHeight: 44, justifyContent: 'center' },
    // The filter row: the Filters button, then the type choices, in the real row's 44 dp.
    filters: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginTop: 6,
      minHeight: 44,
      paddingHorizontal: 16,
    },
    // A day: Home's list card, the day named inside it (its heading line), then its rows.
    day: { marginTop: 5 },
    // The filter row's own 4 dp gap sits above the first day.
    firstDay: { marginTop: 9 },
    // Home's day heading: 10 dp above and 2 below a line of small capitals.
    head: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      minHeight: 28,
      paddingHorizontal: 12,
      paddingTop: 10,
      paddingBottom: 2,
    },
    // The real row: Home’s compact one, 12 dp of side padding and the 32 dp disc in its own slot.
    row: { ...screenStyles.row, minHeight: ROW_H, paddingVertical: 6, paddingHorizontal: 12, gap: 8 },
    slot: { width: MARK, alignItems: 'center', justifyContent: 'center' },
    rowMid: { flex: 1 },
  })
);
