import { View, StyleSheet } from 'react-native';
import { Skeleton } from '@/components/Skeleton';
import { SCREEN, screenStyles } from '@/components/screenStyles';
import { themedStyles } from '@/theme/themedStyles';
import { theme } from '@/constants/theme';
import { WEEK_AREA } from './ActivityWeekStrip';
import { MARK, ROW_H, styles as timeline } from './TimelineDay.styles';

const WEEK_DAYS = [0, 1, 2, 3, 4, 5, 6];
/** How many entries each placeholder day holds. */
const DAYS = [3, 2];

/**
 * Stands in for the page while the first `listTransactions` batch is loading. It is drawn from the same
 * measures as the real page (the figure, the
 * week, the filter row, then each day with its heading), so
 * when the data lands the page fills in rather than reflowing.
 */
export function TransactionsSkeleton({ scope = 'week' }: { scope?: 'week' | 'month' }) {
  const week = scope === 'week';
  return (
    <View>
      <View style={styles.strip}>
        <View style={styles.lead}>
          <Skeleton width={150} height={28} radius={6} />
          <Skeleton width={190} height={12} radius={4} />
        </View>
        {week ? (
          <View style={styles.week}>
            {WEEK_DAYS.map((day) => (
              <View key={day} style={styles.date}>
                <View style={styles.column}>
                  <Skeleton width={12} height={14 + ((day * 13) % 30)} radius={6} />
                </View>
                <Skeleton width={18} height={10} radius={4} style={styles.weekday} />
                <Skeleton width={20} height={16} radius={7} />
              </View>
            ))}
          </View>
        ) : (
          <View style={styles.month}>
            <Skeleton width={112} height={14} radius={5} />
          </View>
        )}
      </View>

      <View style={styles.filters}>
        {[18, 40, 48, 60].map((w) => (
          <Skeleton key={w} width={w} height={12} radius={4} />
        ))}
        <Skeleton width={20} height={20} radius={5} />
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
    strip: { marginHorizontal: SCREEN.gutter, marginTop: theme.layout.screenTopGap },
    lead: { minHeight: 58, justifyContent: 'center', gap: 8 },
    week: { flexDirection: 'row', gap: 2, marginTop: 12, paddingRight: 44 },
    date: { flex: 1, alignItems: 'center', paddingBottom: 4 },
    // The weekday's 13 dp line and the 4 dp above it.
    weekday: { marginTop: 6, marginBottom: 2 },
    column: { height: WEEK_AREA, justifyContent: 'flex-end' },
    month: { marginTop: 4, minHeight: 44, justifyContent: 'center' },
    // The filter row: the type tabs, then the Filters button, in the real row's 44 dp.
    filters: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 4,
      minHeight: 44,
      paddingHorizontal: SCREEN.gutter,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
    },
    day: { marginTop: 6 },
    firstDay: { marginTop: 6 },
    head: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      minHeight: 34,
      paddingHorizontal: 12,
      paddingTop: 10,
      paddingBottom: 2,
    },
    row: { ...screenStyles.row, minHeight: ROW_H, paddingVertical: 6, paddingHorizontal: 12, gap: 12 },
    slot: { width: MARK, alignItems: 'center', justifyContent: 'center' },
    rowMid: { flex: 1 },
  })
);
