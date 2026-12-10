import { View, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { CountUpAmount } from '@/components/CountUpAmount';
import { GrowFill } from '@/components/GrowFill';
import { SummaryCard, SummaryTop, SummarySide, summaryFigureBig } from '@/components/SummaryCard';
import { theme } from '@/constants/theme';
import { formatMoney, formatMaskableMoney } from '@/lib/money';
import { usePrivacy } from '@/theme/PrivacyContext';
import type { GoalsTotals } from './goalPlan';
import { themedStyles } from '@/theme/themedStyles';
import { planWorkspaceCard } from '@/features/plan/plan.styles';

/**
 * First card on Savings goals, a raised surface card like Budgets, with ticks at 25, 50 and 75% on the bar: total saved
 * across active goals, the share of their targets, and the monthly amount that keeps them on pace. With
 * savings amounts hidden, the figure is masked and the share, bar and pace are withheld, as on each goal row.
 */
export function GoalsHero({ totals, ledgerStyle }: { totals: GoalsTotals; ledgerStyle?: boolean }) {
  const { hideAmounts } = usePrivacy();
  const goals = `${totals.goalCount} ${totals.goalCount === 1 ? 'goal' : 'goals'}`;
  return (
    <SummaryCard style={ledgerStyle ? planWorkspaceCard : styles.hero}>
      <SummaryTop
        label="Saved toward goals"
        figure={
          hideAmounts ? (
            <Text style={summaryFigureBig}>{formatMaskableMoney(totals.savedMinor, { masked: true })}</Text>
          ) : (
            <CountUpAmount
              minor={totals.savedMinor}
              style={summaryFigureBig}
              numberOfLines={1}
              adjustsFontSizeToFit
            />
          )
        }
        side={
          !hideAmounts ? (
            <SummarySide
              main={`${Math.round(totals.percent)}% saved`}
              note={`${formatMoney(totals.targetMinor)} total target`}
            />
          ) : undefined
        }
      />
      {!hideAmounts && (
        <View style={styles.track}>
          <GrowFill
            animKey="goals:hero"
            pct={Math.max(0, Math.min(100, totals.percent))}
            style={styles.fill}
          />
          {[25, 50, 75].map((t) => (
            <View key={t} style={[styles.tick, { left: `${t}%` }]} />
          ))}
        </View>
      )}
      <Text style={styles.note}>
        {!hideAmounts && totals.perMonthMinor > 0 && (
          <>
            <Text style={styles.bold}>{formatMoney(totals.perMonthMinor)}</Text> a month to stay on pace
            ·{' '}
          </>
        )}
        {goals}
      </Text>
    </SummaryCard>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    hero: { marginBottom: 12, ...theme.shadow.card },
    tick: { position: 'absolute', top: 0, bottom: 0, width: 1.5, backgroundColor: theme.colors.home.surface },
    bold: { fontFamily: theme.font.bodyBold, color: theme.colors.textPrimary },
    track: { height: 8, borderRadius: 4, backgroundColor: theme.colors.trayTrack, overflow: 'hidden' },
    fill: { height: '100%', borderRadius: 4, backgroundColor: theme.colors.slice.saved },
    note: { fontFamily: theme.font.body, fontSize: 12, lineHeight: 17, color: theme.colors.textSecondary },
  })
);
