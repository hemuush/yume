import { View } from 'react-native';
import { InsightDisclosure } from '@/components/InsightCard';
import { Text } from '@/components/Text';
import type { LoanRateChange } from '@/db/loans';
import { dayMonthYear } from '@/lib/dateLabels';
import { formatMoney } from '@/lib/money';
import { styles } from './loans.styles';

const percent = (bp: number) => `${(bp / 100).toFixed(2)}%`;

/** A floating loan's past rate changes, folded above its schedule. Nothing when it has none. */
export function RateHistory({ changes }: { changes: LoanRateChange[] }) {
  if (changes.length === 0) return null;
  return (
    <InsightDisclosure title="Rate history">
      <View style={styles.tile}>
        {changes.map((r, i) => (
          <View key={r.id} style={[styles.scheduleRow, styles.rateRow, i > 0 && styles.rowRule]}>
            <View style={styles.rateCopy}>
              <Text style={styles.rowLabel}>
                {percent(r.oldRateAnnualBp)} → {percent(r.newRateAnnualBp)}
              </Text>
              <Text style={styles.rowSub}>
                From {dayMonthYear(r.effectiveDate)} ·{' '}
                {r.mode === 'keepTenure' ? 'EMI changed' : 'tenure changed'}
              </Text>
            </View>
            {r.mode === 'keepTenure' && (
              <Text style={[styles.rowValue, styles.rateValue]}>
                {formatMoney(r.oldEmiAmountMinor)} → {formatMoney(r.newEmiAmountMinor)}
              </Text>
            )}
          </View>
        ))}
      </View>
    </InsightDisclosure>
  );
}
