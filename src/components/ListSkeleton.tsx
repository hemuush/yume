import { View, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { theme } from '@/constants/theme';
import { Skeleton } from './Skeleton';
import { SCREEN } from '@/components/screenStyles';
import { SummaryCard } from './SummaryCard';
import { themedStyles } from '@/theme/themedStyles';

/** One skeleton row inside a list-shaped card — `subtitle` adds a second, shorter line under the title (an Upcoming/Recent-activity row); `meter` adds the thin progress-bar-shaped line a Budget row has underneath. */
function RowSkeleton({
  subtitle,
  meter,
  divider,
}: {
  subtitle?: boolean;
  meter?: boolean;
  divider?: boolean;
}) {
  // The marks the loaded rows have, so a row keeps its height and its text its place when they arrive.
  const mark = subtitle ? SCREEN.mark : SCREEN.iconTile;
  return (
    <View style={[styles.row, divider && styles.rowDivider]}>
      <Skeleton width={mark} height={mark} circle />
      <View style={styles.rowMid}>
        <Skeleton width={subtitle ? 130 : 110} height={11} radius={4} />
        {subtitle && <Skeleton width={70} height={8} radius={3} style={{ marginTop: 4 }} />}
        {meter && <Skeleton width={200} height={5} radius={3} style={styles.meter} />}
      </View>
      <Skeleton width={48} height={11} radius={4} />
    </View>
  );
}

/**
 * A list-shaped card, `rows` skeleton rows deep, matching the bordered list cards shared by Home sections and
 * other screens (Budgets, Loans, ...), so it reads as "this kind of list is loading" everywhere.
 */
export function CardRowsSkeleton({
  rows = 2,
  subtitle,
  meter,
}: {
  rows?: number;
  subtitle?: boolean;
  meter?: boolean;
}) {
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel="Loading" style={styles.card}>
      {Array.from({ length: rows }, (_, i) => (
        <RowSkeleton key={i} subtitle={subtitle} meter={meter} divider={i > 0} />
      ))}
    </View>
  );
}

/**
 * Placeholder rows for a list inside a sheet or a card that is already on screen, with no card of their own.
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
            <Skeleton width={130} height={11} radius={4} style={styles.plainMark} />
            <Skeleton width={70} height={8} radius={3} style={[styles.plainMark, { marginTop: 6 }]} />
          </View>
          <Skeleton width={48} height={11} radius={4} style={styles.plainMark} />
        </View>
      ))}
    </View>
  );
}

/** The placeholder for a screen's first summary card: a label, a figure and a bar, in the same card. */
export function SummarySkeleton() {
  return (
    <SummaryCard>
      <Skeleton width={96} height={10} radius={4} />
      <Skeleton width={150} height={22} radius={6} />
      <Skeleton width={240} height={8} radius={4} />
    </SummaryCard>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    card: {
      marginHorizontal: SCREEN.gutter,
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radius.xl,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.borderSoft,
      overflow: 'hidden',
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingVertical: 8,
      paddingHorizontal: SCREEN.rowInset,
      minHeight: SCREEN.rowMinHeight,
    },
    rowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.borderSoft },
    rowMid: { flex: 1 },
    // Never past its column: 200 is wider than a 360dp phone leaves beside the mark and the amount.
    meter: { marginTop: 6, maxWidth: '100%' },
    // Seen on a sheet's grey page as well as on a white card.
    plainMark: { backgroundColor: theme.colors.inkHairline },
    plain: { alignSelf: 'stretch' },
    plainRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  })
);
