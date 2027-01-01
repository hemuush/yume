import { View, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { Skeleton } from './Skeleton';
import { SCREEN } from '@/components/screenStyles';
import { themedStyles } from '@/theme/themedStyles';
import { theme } from '@/constants/theme';

/** One skeleton row of a list — `subtitle` adds a second, shorter line under the title (an Upcoming/Recent-activity row); `meter` adds the 2dp progress line a Budget row has underneath. */
function RowSkeleton({ subtitle, meter }: { subtitle?: boolean; meter?: boolean }) {
  return (
    <View style={styles.row}>
      <Skeleton width={20} height={20} circle />
      <View style={styles.rowMid}>
        <Skeleton width={subtitle ? 130 : 110} height={11} radius={4} />
        {subtitle && <Skeleton width={70} height={8} radius={3} style={{ marginTop: 4 }} />}
        {meter && <Skeleton width={200} height={2} radius={1} style={styles.meter} />}
      </View>
      <Skeleton width={48} height={11} radius={4} />
    </View>
  );
}

/**
 * `rows` still rows on the page, with the icon, words and amount where every list of the app has them, so it reads as
 * "a list is loading" everywhere and nothing moves when the rows arrive.
 */
export function CardRowsSkeleton({
  rows = 2,
  subtitle,
  meter,
  label = 'Loading',
}: {
  rows?: number;
  subtitle?: boolean;
  meter?: boolean;
  /** What a screen reader hears while they show. */
  label?: string;
}) {
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label} style={styles.card}>
      {Array.from({ length: rows }, (_, i) => (
        <RowSkeleton key={i} subtitle={subtitle} meter={meter} />
      ))}
    </View>
  );
}

/**
 * Placeholder rows for a list inside a sheet that is already on screen, with no icon and no side margin.
 * `label` is what a screen reader hears while they show.
 */
export function LoadingRows({
  label,
  rows = 3,
  style,
}: {
  label: string;
  rows?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label} style={[styles.plain, style]}>
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={styles.plainRow}>
          <View style={styles.rowMid}>
            <Skeleton width={130} height={11} radius={4} />
            <Skeleton width={70} height={8} radius={3} style={{ marginTop: 6 }} />
          </View>
          <Skeleton width={48} height={11} radius={4} />
        </View>
      ))}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    card: { marginHorizontal: SCREEN.gutter },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      columnGap: 16,
      paddingVertical: theme.space.row,
      minHeight: SCREEN.rowMinHeight,
    },
    rowMid: { flex: 1 },
    // Never past its column: 200 is wider than a 360dp phone leaves beside the mark and the amount.
    meter: { marginTop: 6, maxWidth: '100%' },
    plain: { alignSelf: 'stretch' },
    plainRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  })
);
