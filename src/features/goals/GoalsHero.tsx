import { View, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Text } from '@/components/Text';
import { CountUpAmount } from '@/components/CountUpAmount';
import { SCREEN } from '@/components/screenStyles';
import { theme } from '@/constants/theme';
import { formatMoney, formatMaskableMoney } from '@/lib/money';
import { usePrivacy } from '@/theme/PrivacyContext';
import { useStacked } from '@/hooks/useStacked';
import { homeInk } from '@/features/home/homeInk';
import type { GoalsTotals } from './goalPlan';
import { themedStyles } from '@/theme/themedStyles';
import { planWorkspaceCard } from '@/features/plan/plan.styles';

/**
 * First card on Savings goals, a washed card like Budgets: the total saved across active goals with the share of
 * their targets as a pill; a bar in four quarters; then Target, Still to save and the monthly amount that keeps them
 * on pace as three facts. With savings amounts hidden, the figure is masked and the share, bar and facts are
 * withheld, as on each goal tile.
 */
export function GoalsHero({ totals, ledgerStyle }: { totals: GoalsTotals; ledgerStyle?: boolean }) {
  const { hideAmounts } = usePrivacy();
  const stacked = useStacked();
  const goals = `${totals.goalCount} ${totals.goalCount === 1 ? 'goal' : 'goals'}`;
  const percent = Math.max(0, Math.min(100, totals.percent));
  const left = Math.max(0, totals.targetMinor - totals.savedMinor);
  return (
    <LinearGradient
      colors={[homeInk.panelTop, homeInk.panelBottom]}
      style={[styles.card, ledgerStyle && planWorkspaceCard]}
    >
      <View style={styles.lead}>
        <View style={styles.leadText}>
          <Text style={styles.label}>Saved toward goals</Text>
          {hideAmounts ? (
            <Text style={styles.figure}>{formatMaskableMoney(totals.savedMinor, { masked: true })}</Text>
          ) : (
            <CountUpAmount
              minor={totals.savedMinor}
              style={styles.figure}
              numberOfLines={stacked ? undefined : 1}
              adjustsFontSizeToFit={!stacked}
            />
          )}
        </View>
        {!hideAmounts && (
          <View style={styles.pill}>
            <Text
              style={styles.pillText}
            >{`${left > 0 ? Math.min(99, Math.round(percent)) : Math.round(percent)}% saved`}</Text>
          </View>
        )}
      </View>
      {!hideAmounts ? (
        <>
          <View style={styles.bar} accessible={false} importantForAccessibility="no-hide-descendants">
            {[0, 1, 2, 3].map((quarter) => (
              <View key={quarter} style={styles.quarter}>
                <View
                  style={[
                    styles.quarterFill,
                    { width: `${Math.max(0, Math.min(100, (percent - quarter * 25) * 4))}%` },
                  ]}
                />
              </View>
            ))}
          </View>
          <View style={[styles.facts, stacked && styles.factsStacked]}>
            <Fact label="Target" value={formatMoney(totals.targetMinor)} />
            <Fact label="Still to save" value={formatMoney(left)} divider={!stacked} />
            <Fact
              label={`A month · ${goals}`}
              value={totals.perMonthMinor > 0 ? formatMoney(totals.perMonthMinor) : '—'}
              divider={!stacked}
            />
          </View>
        </>
      ) : (
        <Text style={styles.label}>{goals}</Text>
      )}
    </LinearGradient>
  );
}

function Fact({ label, value, divider }: { label: string; value: string; divider?: boolean }) {
  return (
    <View style={[styles.fact, divider && styles.factDivider]}>
      <Text style={styles.factLabel}>{label}</Text>
      <Text style={styles.factValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    card: {
      marginHorizontal: SCREEN.gutter,
      marginBottom: 12,
      paddingHorizontal: 16,
      paddingTop: 14,
      paddingBottom: 12,
      borderRadius: 26,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      ...theme.shadow.card,
    },
    lead: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
    leadText: { flexShrink: 1, minWidth: 0 },
    label: { fontFamily: theme.font.body, fontSize: 13, color: homeInk.secondary },
    figure: {
      fontFamily: theme.font.bodyBold,
      fontSize: 34,
      lineHeight: 40,
      letterSpacing: -1,
      color: homeInk.text,
      fontVariant: ['tabular-nums'],
    },
    pill: {
      marginTop: 2,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 14,
      backgroundColor: homeInk.chip,
    },
    pillText: { fontFamily: theme.font.bodyBold, fontSize: 12.5, color: homeInk.link },
    bar: { flexDirection: 'row', gap: 3, height: 8, marginTop: 10 },
    quarter: { flex: 1, borderRadius: 4, overflow: 'hidden', backgroundColor: homeInk.rest },
    quarterFill: { height: 8, backgroundColor: theme.colors.slice.saved },
    facts: {
      flexDirection: 'row',
      marginTop: 12,
      paddingTop: 10,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: homeInk.divider,
    },
    factsStacked: { flexDirection: 'column', gap: 8 },
    fact: { flex: 1, minWidth: 0, alignItems: 'center' },
    factDivider: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: homeInk.divider },
    factLabel: { fontFamily: theme.font.body, fontSize: 12, color: homeInk.secondary },
    factValue: {
      fontFamily: theme.font.bodyBold,
      fontSize: 15,
      color: homeInk.text,
      fontVariant: ['tabular-nums'],
    },
  })
);
