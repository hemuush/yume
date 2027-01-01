import { StyleSheet, View } from 'react-native';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';

/** The smallest and the largest bead, and the least today's shows at. */
const LEAST = 4;
const MOST = 9;
const TODAY = 6;

/**
 * The marks of a calendar that shows spending, the same as on Home's ring: a bead as large as the day's share (0 to 1) of
 * the month's busiest day, coral for today, and an open circle where a bill is due.
 */
export function DayBead({
  share,
  today = false,
  bill = false,
}: {
  share: number;
  today?: boolean;
  bill?: boolean;
}) {
  const size = Math.max(today ? TODAY : 0, share > 0 ? LEAST + (MOST - LEAST) * Math.min(1, share) : 0);
  return (
    <View style={styles.row}>
      {size > 0 && (
        <View
          style={[styles.bead, { width: size, height: size, borderRadius: size / 2 }, today && styles.today]}
        />
      )}
      {bill && <BillMark />}
    </View>
  );
}

/** Something due: an open circle. Once its date has passed unpaid it is filled, in red. */
export function BillMark({ late = false }: { late?: boolean }) {
  return <View style={[styles.bill, late && styles.late]} />;
}

const styles = themedStyles(() =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', columnGap: 2 },
    bead: { backgroundColor: theme.colors.data },
    today: { backgroundColor: theme.colors.coral },
    bill: { width: 7, height: 7, borderRadius: 3.5, borderWidth: 1.5, borderColor: theme.colors.link },
    late: { borderColor: theme.colors.expense, backgroundColor: theme.colors.expense },
  })
);
