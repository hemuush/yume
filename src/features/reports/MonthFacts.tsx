import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { ScaleButton } from '@/components/ScaleButton';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';
import { formatMoneyDisplay } from '@/lib/money';
import { roundedMinor } from '@/lib/round';
import type { BudgetCover } from './reportsInsights';
import type { BudgetRowLine, MonthInputs } from './useReportsData';

const money = (minor: number) => formatMoneyDisplay(roundedMinor(minor));
const signed = (minor: number) => (minor < 0 ? '−' : '') + money(Math.abs(minor));

/**
 * The figures under the Kept card: where a running month will end, what goes out on an ordinary day, what is
 * still due, and the budgets. Other periods show their average spend instead of a forecast.
 */
export function MonthFacts({
  income,
  spent,
  countedDays,
  byMonth,
  inProgress,
  running,
  inputs,
  estimateMinor,
  budget,
  budgetRows,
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
  budget: BudgetCover | null;
  budgetRows: BudgetRowLine[];
  ready: boolean;
}) {
  const [open, setOpen] = useState(false);
  if (!ready || countedDays <= 0) return null;
  const facts: { label: string; value: string; sub: string }[] = [];
  if (running) {
    if (estimateMinor != null)
      facts.push(
        income > 0
          ? { label: 'Month end, kept', value: '≈' + signed(income - estimateMinor), sub: 'estimate' }
          : { label: 'Month end, spent', value: '≈' + money(estimateMinor), sub: 'estimate' }
      );
    if (inputs) {
      facts.push({
        label: 'Everyday spend',
        value: money(inputs.everydaySpentMinor / countedDays),
        sub: 'a day, bills aside',
      });
      facts.push({ label: 'Still due', value: money(inputs.stillDueMinor), sub: 'this month' });
    }
  } else if (spent > 0) {
    const months = Math.max(1, countedDays / (365.25 / 12));
    facts.push({
      label: 'Average spend',
      value: money(spent / (byMonth ? months : countedDays)),
      sub: `${byMonth ? 'a month' : 'a day'}${inProgress ? ' so far' : ''}`,
    });
  }
  const over = budgetRows
    .filter((b) => b.spentMinor > b.limitMinor)
    .sort((a, b) => b.spentMinor - b.limitMinor - (a.spentMinor - a.limitMinor));
  if (facts.length === 0 && !budget) return null;
  // Counted as listed: a budget inside a budgeted category has its own row but is not added to the total twice.
  const count = budgetRows.length || budget?.count || 0;
  const countLabel = `${count} budget${count === 1 ? '' : 's'}`;
  return (
    <View style={s.card}>
      {facts.length > 0 && (
        <View style={s.facts}>
          {facts.map((f) => (
            <View
              key={f.label}
              style={s.fact}
              accessible
              accessibilityLabel={`${f.label}, ${f.value}, ${f.sub}`}
            >
              <Text style={s.small}>{f.label}</Text>
              <Text style={s.value} numberOfLines={1} adjustsFontSizeToFit>
                {f.value}
              </Text>
              <Text style={s.small}>{f.sub}</Text>
            </View>
          ))}
        </View>
      )}
      {budget && (
        <ScaleButton
          style={[s.budgets, facts.length > 0 && s.divided]}
          accessibilityRole="button"
          accessibilityLabel={`${countLabel}: ${money(budget.spentMinor)} of ${money(budget.limitMinor)} used. ${open ? 'Hide' : 'Show'}`}
          accessibilityState={{ expanded: open }}
          onPress={() => setOpen((v) => !v)}
        >
          <View style={s.row}>
            <Text
              style={s.title}
            >{`${countLabel}: ${money(budget.spentMinor)} of ${money(budget.limitMinor)}`}</Text>
            {budgetRows.length > 0 && <Text style={s.link}>{open ? 'Hide' : 'Show'}</Text>}
          </View>
          <Bar used={budget.spentMinor / budget.limitMinor} />
          {over.length > 0 && (
            <Text
              style={s.over}
            >{`${over[0].name} is ${money(over[0].spentMinor - over[0].limitMinor)} over`}</Text>
          )}
        </ScaleButton>
      )}
      {budget &&
        open &&
        budgetRows.map((b) => (
          <View key={b.id} style={s.line}>
            <View style={s.row}>
              <Text style={s.name}>{b.name}</Text>
              <Text style={b.spentMinor > b.limitMinor ? s.over : s.small}>
                {`${money(b.spentMinor)} of ${money(b.limitMinor)}`}
              </Text>
            </View>
            <Bar used={b.limitMinor > 0 ? b.spentMinor / b.limitMinor : 1} />
          </View>
        ))}
    </View>
  );
}

function Bar({ used }: { used: number }) {
  return (
    <View style={s.track}>
      <View
        style={[
          s.fill,
          {
            width: `${Math.max(0, Math.min(1, used)) * 100}%`,
            backgroundColor: used > 1 ? theme.colors.expenseText : theme.colors.ink,
          },
        ]}
      />
    </View>
  );
}

const s = themedStyles(() =>
  StyleSheet.create({
    card: {
      backgroundColor: theme.colors.home.surface,
      borderRadius: 22,
      padding: 14,
      gap: 10,
      marginTop: 8,
    },
    facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    fact: { flexGrow: 1, flexBasis: 90, gap: 2 },
    small: { fontFamily: theme.font.body, fontSize: 11, color: theme.colors.textSecondary },
    value: {
      fontFamily: theme.font.bodyBold,
      fontSize: 16,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    budgets: { minHeight: 44, justifyContent: 'center', gap: 6 },
    divided: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.borderSoft,
      paddingTop: 10,
    },
    row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 },
    title: {
      flexShrink: 1,
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      color: theme.colors.textPrimary,
    },
    name: { flexShrink: 1, fontFamily: theme.font.body, fontSize: 13, color: theme.colors.textPrimary },
    link: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.link },
    over: { fontFamily: theme.font.bodyMedium, fontSize: 12, color: theme.colors.expenseText },
    line: { gap: 4 },
    track: { height: 6, borderRadius: 3, overflow: 'hidden', backgroundColor: theme.colors.inkHairline },
    fill: { height: 6, borderRadius: 3 },
  })
);
