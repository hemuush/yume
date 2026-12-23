import { View, StyleSheet } from 'react-native';
import { Overview } from '@/components/Overview';
import { theme } from '@/constants/theme';
import { formatMoney, formatMaskableMoney } from '@/lib/money';
import { longMonth } from '@/lib/dateLabels';
import { usePrivacy } from '@/theme/PrivacyContext';
import { themedStyles } from '@/theme/themedStyles';
import type { GoalsTotals } from './goalFigures';

/**
 * The top card of Goals: what is saved across the goals, how far that is toward their targets, what is still to
 * save and what this month needs. With amounts hidden the total is masked and the rest is withheld, as on each row.
 */
export function GoalsHero({ totals, today }: { totals: GoalsTotals; today: string }) {
  const { hideAmounts } = usePrivacy();
  const share = totals.targetMinor > 0 ? Math.floor((totals.savedMinor / totals.targetMinor) * 100) : 0;
  const late = totals.lateCount > 0;
  const month = longMonth(today);
  return (
    <View style={styles.spacing}>
      <Overview
        label="Saved toward goals"
        minor={totals.savedMinor}
        text={hideAmounts ? formatMaskableMoney(totals.savedMinor, { masked: true }) : undefined}
        pill={hideAmounts ? null : late ? `${totals.lateCount} late` : `${share}% saved`}
        pillTone={late ? 'warn' : 'good'}
        facts={
          hideAmounts
            ? []
            : [
                { label: 'Target', value: formatMoney(totals.targetMinor) },
                { label: 'Still to save', value: formatMoney(totals.targetMinor - totals.savedMinor) },
                totals.toAddMinor > 0
                  ? { label: `${month} needs`, value: formatMoney(totals.toAddMinor), tone: 'warn' }
                  : { label: month, value: totals.shareMinor > 0 ? 'Covered' : 'Nothing due', tone: 'good' },
              ]
        }
      >
        {!hideAmounts && (
          <View style={styles.track}>
            <View style={[styles.bar, { width: `${Math.min(100, share)}%` }]} />
          </View>
        )}
      </Overview>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    spacing: { marginBottom: 0 },
    track: {
      height: 6,
      marginTop: 8,
      borderRadius: 3,
      overflow: 'hidden',
      backgroundColor: theme.colors.inkHairline,
    },
    bar: { height: 6, backgroundColor: theme.colors.incomeText },
  })
);
