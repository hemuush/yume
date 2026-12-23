import { StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { Overview } from '@/components/Overview';
import { theme } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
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

const daysLabel = (n: number) => (n === 1 ? '1 day' : `${n} days`);

/** What the money left comes to a day: "about ₹793 a day for 8 days". */
function allowance(b: Pick<BudgetBoard, 'perDayMinor' | 'daysLeft'>): string {
  const days = daysLabel(b.daysLeft);
  if (b.daysLeft === 0) return 'Last day of the month';
  return b.perDayMinor != null ? `about ${formatMoney(b.perDayMinor)} a day for ${days}` : `${days} to go`;
}

/**
 * The top card of Budgets: by how much the month is over its limits, or else what the budgets still hold, then what
 * was spent, what was budgeted and what is still free. An overspent budget is not taken off the others' money.
 */
export function BudgetsHero({ board }: { board: BudgetBoard }) {
  const net = board.spentMinor - board.limitMinor;
  const over = net > 0;
  const status = boardStatus(board);
  const label = over ? 'Over budget this month' : 'Left to spend';
  const minor = over ? net : board.leftMinor;
  const note = allowance(board);
  const count = board.watch.length + board.ok.length + board.paid.length;
  return (
    <Overview
      label={label}
      minor={minor}
      tone={over ? 'bad' : 'plain'}
      pill={board.overCount > 0 ? `${board.overCount} of ${count} over` : status.text}
      pillTone={status.tone === 'over' ? 'bad' : status.tone === 'low' ? 'warn' : 'good'}
      summary={`${label}, ${formatMoney(minor)}, ${note}. ${status.text}.`}
      facts={[
        { label: 'Spent', value: formatMoney(board.spentMinor) },
        { label: 'Budgeted', value: formatMoney(board.limitMinor) },
        { label: 'Still free', value: formatMoney(board.leftMinor), tone: 'good' },
      ]}
    >
      <Text style={styles.note}>
        {board.perDayMinor != null
          ? `${formatMoney(board.perDayMinor)} a day for ${daysLabel(board.daysLeft)}`
          : note}
      </Text>
      {board.nestedCount > 0 && (
        <Text style={styles.note}>Subcategory limits are included in their parent budget totals.</Text>
      )}
    </Overview>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    note: {
      marginTop: 1,
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 17,
      color: homeInk.secondary,
    },
  })
);
