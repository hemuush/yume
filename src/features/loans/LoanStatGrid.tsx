import { View, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { FIGURE_LABEL } from '@/constants/textStyles';
import { theme } from '@/constants/theme';
import { useStacked } from '@/hooks/useStacked';
import { themedStyles } from '@/theme/themedStyles';

interface LoanStat {
  label: string;
  value: string;
  /** A line under the value: a date, a total. */
  sub?: string;
  /** The line is about something late: red, as late is everywhere. */
  late?: boolean;
}

/** Headline facts in even columns, side by side; they stack, ruled apart, on narrow screens or with larger text. */
export function LoanStatGrid({ stats }: { stats: LoanStat[] }) {
  const stacked = useStacked();
  return (
    <View style={[styles.card, stacked && styles.cardStacked]}>
      {stats.map((s, i) => (
        <View
          key={s.label}
          style={[styles.cell, stacked && styles.cellStacked, i > 0 && stacked && styles.dividerTop]}
        >
          <Text style={styles.label}>{s.label}</Text>
          <Text style={styles.value} numberOfLines={stacked ? undefined : 1} adjustsFontSizeToFit={!stacked}>
            {s.value}
          </Text>
          {s.sub ? <Text style={[styles.sub, s.late && styles.late]}>{s.sub}</Text> : null}
        </View>
      ))}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    card: { flexDirection: 'row', marginBottom: 10 },
    cardStacked: { flexDirection: 'column' },
    cell: { flex: 1, minWidth: 0, alignItems: 'center', paddingHorizontal: 6, paddingVertical: 8 },
    cellStacked: { flex: 0, alignItems: 'flex-start', paddingHorizontal: 0 },
    dividerTop: { borderTopWidth: 1, borderTopColor: theme.colors.divider },
    label: { ...FIGURE_LABEL, fontSize: 12, lineHeight: 17 },
    value: {
      fontFamily: theme.font.bodyMedium,
      fontVariant: ['tabular-nums'],
      fontSize: 15,
      color: theme.colors.textPrimary,
      marginTop: 2,
    },
    late: { fontFamily: theme.font.bodyBold, color: theme.colors.expenseText },
    sub: {
      fontFamily: theme.font.body,
      fontSize: 11,
      lineHeight: 16,
      textAlign: 'center',
      color: theme.colors.textSecondary,
    },
  })
);
