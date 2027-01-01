import { View, StyleSheet } from 'react-native';
import { CAPSULE } from '@/components/Capsule';
import { HEADER } from '@/components/headerMetrics';
import { Skeleton } from '@/components/Skeleton';
import { ROW_GAP, ROW_ICON } from '@/components/rowMetrics';
import { SCREEN, screenStyles, tile } from '@/components/screenStyles';
import { themedStyles } from '@/theme/themedStyles';
import { theme } from '@/constants/theme';
import { WEEK_AREA, WEEK_TRACK } from './ActivityWeekStrip';
import { ROW_H, styles as timeline } from './TimelineDay.styles';
import { styles as activity } from './transactions.styles';
import { useStacked } from '@/hooks/useStacked';

/** The placeholder week's columns: any seven uneven heights. */
const WEEK_HEIGHTS = [24, 42, 62, 20, 54, 14, WEEK_TRACK];
/** How many entries each placeholder day holds. */
const DAYS = [3, 2];

/**
 * Stands in for the page while the first `listTransactions` batch is loading. It is drawn from the same
 * measures as the real page (the figure, the picture under it, the filter row, then each day's heading and rows), so
 * when the data lands the page fills in rather than reflowing.
 */
export function TransactionsSkeleton({ scope = 'week' }: { scope?: 'week' | 'month' }) {
  const stacked = useStacked();
  const week = scope === 'week';
  return (
    <View>
      <View style={styles.strip}>
        <View style={styles.lead}>
          <Skeleton width={120} height={10} radius={5} />
          <Skeleton width={190} height={38} radius={10} />
          <Skeleton width={150} height={10} radius={5} />
        </View>
        <View style={styles.panel}>
          {week ? (
            <View style={styles.week}>
              {WEEK_HEIGHTS.map((height, day) => (
                <View key={day} style={styles.date}>
                  <View style={styles.column}>
                    <Skeleton width={CAPSULE} height={height} radius={CAPSULE / 2} />
                  </View>
                  <Skeleton width={22} height={9} radius={4} style={styles.weekday} />
                </View>
              ))}
            </View>
          ) : (
            <View style={styles.month}>
              <Skeleton width={112} height={14} radius={5} />
            </View>
          )}
          <View style={styles.split}>
            <View style={styles.splitBar} />
            <View style={[styles.keys, stacked && styles.stacked]}>
              {[0, 1, 2].map((key) => (
                <View key={key} style={styles.key} />
              ))}
            </View>
          </View>
          <View style={styles.foot}>
            <Skeleton width={128} height={9} radius={4} />
            <Skeleton width={48} height={11} radius={4} />
          </View>
        </View>
      </View>

      <View style={styles.filters}>
        <Skeleton width={HEADER.disc} height={HEADER.disc} circle />
        <View style={styles.types} />
      </View>
      <View style={activity.filterGap} />

      {DAYS.map((rows, d) => (
        <View key={d} style={timeline.day}>
          <View style={timeline.lane}>
            <View style={styles.head}>
              <Skeleton width={56} height={11} radius={4} />
              <Skeleton width={64} height={9} radius={4} />
            </View>
            <View style={timeline.rows}>
              {Array.from({ length: rows }, (_, i) => (
                <View key={i}>
                  {i > 0 && <View style={timeline.separator} />}
                  <View style={styles.row}>
                    <Skeleton width={ROW_ICON} height={ROW_ICON} circle />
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
        </View>
      ))}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    strip: { marginHorizontal: SCREEN.gutter, marginTop: theme.layout.screenTopGap },
    // The label's 16, the figure's 56 and the line's 19, with the real block's own padding around them.
    lead: {
      height: 111,
      paddingTop: 12,
      paddingBottom: 8,
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    panel: { ...tile(), marginTop: 10 },
    week: { flexDirection: 'row', marginTop: 12 },
    date: { flex: 1, alignItems: 'center' },
    // The weekday's 14 dp line under its gap.
    weekday: { marginTop: 11, marginBottom: 2 },
    column: { height: WEEK_AREA, justifyContent: 'flex-end' },
    month: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
    split: { marginTop: 12 },
    keys: { flexDirection: 'row', gap: 6, marginTop: 8 },
    stacked: { flexDirection: 'column' },
    splitBar: { height: 8, borderRadius: 4, backgroundColor: theme.colors.surfaceAlt },
    key: { flexGrow: 1, minHeight: 40, borderRadius: 20, backgroundColor: theme.colors.surfaceAlt },
    foot: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    // The filter row: the Filters button, then the type choices, in the real row's 50 dp.
    filters: {
      flexDirection: 'row',
      alignItems: 'center',
      columnGap: 8,
      marginTop: 4,
      height: 50,
      paddingHorizontal: SCREEN.gutter,
    },
    types: {
      flex: 1,
      height: HEADER.disc,
      borderRadius: HEADER.disc / 2,
      backgroundColor: theme.colors.surface,
    },
    // The real heading's own room above and below its words.
    head: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      minHeight: 32,
      paddingTop: 12,
      paddingBottom: 9,
    },
    row: {
      ...screenStyles.row,
      minHeight: ROW_H,
      paddingVertical: theme.space.row,
      gap: undefined,
      columnGap: ROW_GAP,
    },
    rowMid: { flex: 1 },
  })
);
