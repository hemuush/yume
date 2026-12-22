import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { useStacked } from '@/hooks/useStacked';
import { themedStyles } from '@/theme/themedStyles';
import { formatMoneyDisplay } from '@/lib/money';
import { roundedMinor } from '@/lib/round';
import type { MonthInputs } from './useReportsData';

const money = (minor: number) => formatMoneyDisplay(roundedMinor(minor));
const signed = (minor: number) => (minor < 0 ? '−' : '') + money(Math.abs(minor));

/**
 * The strip under the Kept card: where a running month will end, what goes out on an ordinary day and what is
 * still due. Other periods show their average spend instead of a forecast.
 */
export function MonthStrip({
  income,
  spent,
  countedDays,
  byMonth,
  inProgress,
  running,
  inputs,
  estimateMinor,
  ready,
}: {
  income: number;
  spent: number;
  countedDays: number;
  byMonth: boolean;
  inProgress: boolean;
  running: boolean;
  inputs: MonthInputs | null;
  estimateMinor: number | null;
  ready: boolean;
}) {
  const stacked = useStacked();
  if (!ready || countedDays <= 0) return null;
  const cells: { label: string; value: string; sub: string; positive?: boolean }[] = [];
  if (running) {
    if (estimateMinor != null)
      cells.push(
        income > 0
          ? {
              label: 'Month end, kept',
              value: '≈' + signed(income - estimateMinor),
              sub: 'estimate',
              positive: income >= estimateMinor,
            }
          : { label: 'Month end, spent', value: '≈' + money(estimateMinor), sub: 'estimate' }
      );
    if (inputs) {
      cells.push({
        label: 'Everyday spend',
        value: money(inputs.everydaySpentMinor / countedDays),
        sub: 'a day, bills aside',
      });
      cells.push({ label: 'Still due', value: money(inputs.stillDueMinor), sub: 'this month' });
    }
  } else if (spent > 0) {
    const months = Math.max(1, countedDays / (365.25 / 12));
    cells.push({
      label: 'Average spend',
      value: money(spent / (byMonth ? months : countedDays)),
      sub: `${byMonth ? 'a month' : 'a day'}${inProgress ? ' so far' : ''}`,
    });
  }
  if (cells.length === 0) return null;
  return (
    <View style={[s.strip, stacked && s.stacked]}>
      {cells.map((c, i) => (
        <View
          key={c.label}
          style={[s.cell, stacked && s.cellStacked, i > 0 && (stacked ? s.above : s.beside)]}
          accessible
          accessibilityLabel={`${c.label}, ${c.value}, ${c.sub}`}
        >
          <Text style={s.label}>{c.label}</Text>
          <Text
            style={[s.value, c.positive != null && (c.positive ? s.up : s.down)]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {c.value}
          </Text>
          <Text style={s.sub}>{c.sub}</Text>
        </View>
      ))}
    </View>
  );
}

const s = themedStyles(() =>
  StyleSheet.create({
    strip: {
      flexDirection: 'row',
      marginTop: 8,
      borderRadius: theme.radius.xl,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.borderSoft,
      backgroundColor: theme.colors.home.surface,
      overflow: 'hidden',
    },
    stacked: { flexDirection: 'column' },
    cell: { flex: 1, minWidth: 0, paddingHorizontal: 11, paddingVertical: 6, gap: 1 },
    cellStacked: { flex: 0 },
    beside: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: theme.colors.borderSoft },
    above: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.borderSoft },
    label: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textSecondary },
    value: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 17,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    up: { color: theme.colors.incomeText },
    down: { color: theme.colors.expenseText },
    sub: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textMuted },
  })
);
