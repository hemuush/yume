import { View, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Text } from '@/components/Text';
import { CountUpAmount } from '@/components/CountUpAmount';
import { BalanceLabel, balanceStyles as balance } from '@/components/BalanceSummary';
import { theme } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import { useStacked } from '@/hooks/useStacked';
import { themedStyles } from '@/theme/themedStyles';
import { homeInk } from '@/features/home/homeInk';
import type { BudgetBoard } from './budgetForecast';

/** The state of the month's budgets in a few words, and how it is coloured. */
export function boardStatus(b: Pick<BudgetBoard, 'overCount' | 'lowCount' | 'early'>): {
  text: string;
  tone: 'ok' | 'low' | 'over';
} {
  if (b.overCount > 0)
    return { text: `${b.overCount} over${b.lowCount > 0 ? `, ${b.lowCount} low` : ''}`, tone: 'over' };
  if (b.lowCount > 0) return { text: `${b.lowCount} low`, tone: 'low' };
  return { text: b.early ? 'Just started' : 'On track', tone: 'ok' };
}

/** What the money left comes to a day: "about ₹793 a day for 8 days". */
function allowance(b: Pick<BudgetBoard, 'perDayMinor' | 'daysLeft'>): string {
  const days = b.daysLeft === 1 ? '1 day' : `${b.daysLeft} days`;
  if (b.daysLeft === 0) return 'Last day of the month';
  return b.perDayMinor != null ? `about ${formatMoney(b.perDayMinor)} a day for ${days}` : `${days} to go`;
}

/**
 * The top card of Budgets: what the budgets still hold together, how many are over or running low, and what that
 * leaves a day. An overspent budget is counted in the pill, not taken off the others' money; with nothing left
 * anywhere the card says by how much they are over instead.
 */
export function BudgetsHero({ board }: { board: BudgetBoard }) {
  const stacked = useStacked();
  const over = board.leftMinor === 0 && board.overMinor > 0;
  const status = boardStatus(board);
  const label = over ? 'Over your budgets' : 'Left to spend';
  const minor = over ? board.overMinor : board.leftMinor;
  const note = allowance(board);
  return (
    <LinearGradient
      colors={[homeInk.panelTop, homeInk.panelBottom]}
      style={balance.card}
      accessible
      accessibilityLabel={`${label}, ${formatMoney(minor)}, ${note}. ${status.text}.`}
    >
      <View style={[balance.lead, stacked && balance.leadStacked]}>
        <View style={balance.leadText}>
          <BalanceLabel icon="wallet-outline">{label}</BalanceLabel>
          <CountUpAmount
            minor={minor}
            style={[balance.figure, over && styles.figureOver]}
            numberOfLines={stacked ? undefined : 1}
            adjustsFontSizeToFit={!stacked}
          />
        </View>
        <View style={[styles.pill, styles[`pill_${status.tone}`]]}>
          <Text style={[styles.pillText, styles[`text_${status.tone}`]]}>{status.text}</Text>
        </View>
      </View>
      <Text style={styles.note}>{note}</Text>
      {board.nestedCount > 0 && (
        <Text style={styles.note}>Subcategory limits are included in their parent budget totals.</Text>
      )}
    </LinearGradient>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    figureOver: { color: theme.colors.expenseText },
    pill: { flexShrink: 1, marginTop: 2, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 14 },
    pill_ok: { backgroundColor: theme.colors.incomeTint },
    pill_low: { backgroundColor: theme.colors.dueRow },
    pill_over: { backgroundColor: theme.colors.expenseTint },
    pillText: { fontFamily: theme.font.bodyBold, fontSize: 12 },
    text_ok: { color: homeInk.positive },
    text_low: { color: theme.colors.warnInk },
    text_over: { color: homeInk.negative },
    note: {
      marginTop: 1,
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 17,
      color: homeInk.secondary,
    },
  })
);
