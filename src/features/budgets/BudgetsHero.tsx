import { View, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Text } from '@/components/Text';
import { CountUpAmount } from '@/components/CountUpAmount';
import { balanceStyles as balance } from '@/components/BalanceSummary';
import { theme } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import { useStacked } from '@/hooks/useStacked';
import { themedStyles } from '@/theme/themedStyles';
import { homeInk } from '@/features/home/homeInk';
import { LeftTrend } from './LeftTrend';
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

const daysLabel = (n: number) => (n === 1 ? '1 day' : `${n} days`);

/** What the money left comes to a day: "about ₹793 a day for 8 days". */
function allowance(b: Pick<BudgetBoard, 'perDayMinor' | 'daysLeft'>): string {
  const days = daysLabel(b.daysLeft);
  if (b.daysLeft === 0) return 'Last day of the month';
  return b.perDayMinor != null ? `about ${formatMoney(b.perDayMinor)} a day for ${days}` : `${days} to go`;
}

/**
 * The top card of Budgets: what the budgets still hold together, what that leaves a day, and how it went down so
 * far. An overspent budget is not taken off the others' money; with nothing left anywhere the card says by how much
 * they are over instead. How many are over or low is read out, and seen on the tiles.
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
      <View style={styles.top}>
        <View style={styles.words}>
          <Text style={balance.label}>{label}</Text>
          <CountUpAmount
            minor={minor}
            style={[balance.figure, over && styles.figureOver]}
            numberOfLines={stacked ? undefined : 1}
            adjustsFontSizeToFit={!stacked}
          />
          <Text style={styles.note}>
            {board.perDayMinor != null && (
              <Text style={styles.perDay}>{formatMoney(board.perDayMinor)} a day </Text>
            )}
            {board.perDayMinor != null ? `for ${daysLabel(board.daysLeft)}` : note}
          </Text>
        </View>
        {!stacked && board.trend.length > 2 && (
          <LeftTrend trend={board.trend} daysInMonth={board.daysInMonth} />
        )}
      </View>
      {board.nestedCount > 0 && (
        <Text style={styles.note}>Subcategory limits are included in their parent budget totals.</Text>
      )}
    </LinearGradient>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    figureOver: { color: theme.colors.expenseText },
    top: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    words: { flexShrink: 1, minWidth: 0 },
    perDay: { fontFamily: theme.font.bodyBold, color: homeInk.text },
    note: {
      marginTop: 1,
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 17,
      color: homeInk.secondary,
    },
  })
);
