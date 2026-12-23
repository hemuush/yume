import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { listGoalMonths, type GoalFlow } from '@/db/goalHistory';
import { useToday } from '@/features/budgets/useToday';
import { blockFill } from '@/lib/categoryTone';
import { shortMonth, shortMonthYear } from '@/lib/dateLabels';
import { shade } from '@/lib/color';
import { goalLook } from '@/lib/goalLook';
import { noBreak } from '@/lib/keepTogether';
import { formatMoney } from '@/lib/money';
import { withPressed } from '@/lib/pressed';
import { themedStyles } from '@/theme/themedStyles';
import type { SavingsGoal } from '@/types';
import { goalFigures, goalLanding, lateText } from './goalFigures';

const BAR = 40;

/** A step that moves the finish date but keeps the figure round: ₹100 for a small goal, up to ₹5,000 for a big one. */
function stepFor(targetMinor: number): number {
  return [10_000, 50_000, 100_000, 500_000].find((step) => targetMinor <= step * 100) ?? 500_000;
}

/**
 * "What if" for a goal: an amount a month to try, and the month it would get there with it. Under it, what the usual
 * month has been and what the last four months brought. Nothing here is saved.
 */
export function GoalPace({ goal, flow }: { goal: SavingsGoal; flow?: GoalFlow }) {
  const today = useToday();
  const f = goalFigures(goal, flow, today);
  const step = stepFor(goal.targetAmountMinor);
  const start = f.usualMinor || f.shareMinor || step;
  const [tried, setTried] = useState<number | null>(null);
  const perMonth = tried ?? start;
  const landing = goalLanding(goal, perMonth, flow?.monthMinor ?? 0, today);
  const change = (by: number) => {
    const next =
      by > 0 ? Math.floor(perMonth / step) * step + step : Math.ceil(perMonth / step) * step - step;
    setTried(Math.min(f.leftMinor, Math.max(0, next)));
  };
  const late = lateText(landing);
  const button = (icon: 'minus' | 'plus', label: string, by: number, disabled: boolean) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={4}
      onPress={() => change(by)}
      style={withPressed([styles.step, disabled && styles.off])}
    >
      <Feather name={icon} size={17} color={theme.colors.textPrimary} />
    </Pressable>
  );
  return (
    <View style={styles.card}>
      <View style={styles.try}>
        {button('minus', 'Less a month', -step, perMonth <= 0)}
        <View style={styles.middle} accessibilityLiveRegion="polite">
          <Text style={styles.figure}>
            {formatMoney(perMonth)}
            <Text style={styles.unit}> a month</Text>
          </Text>
          <Text style={styles.lands}>
            {landing ? `Reached in ${shortMonthYear(landing.month)}` : 'Not reached at this rate'}
            {!!late && (
              <Text
                style={[styles.late, (landing?.lateMonths ?? 0) > 0 && styles.bad]}
              >{`, ${noBreak(late)}`}</Text>
            )}
          </Text>
        </View>
        {button('plus', 'More a month', step, perMonth >= f.leftMinor)}
      </View>
      <Fact
        label="You save lately"
        value={f.usualMinor > 0 ? `${formatMoney(f.usualMinor)} a month` : 'Nothing yet'}
      />
      {f.shareMinor > 0 && (
        <Fact
          label={`Needed to make ${shortMonthYear(goal.targetDate!)}`}
          value={`${formatMoney(f.shareMinor)} a month`}
        />
      )}
      <GoalMonths goal={goal} today={today} />
    </View>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.fact}>
      <Text style={styles.factLabel}>{label}</Text>
      <Text style={styles.factValue}>{value}</Text>
    </View>
  );
}

/** What each of the last four months brought. Left out when nothing went in or out. */
function GoalMonths({ goal, today }: { goal: SavingsGoal; today: string }) {
  const [months, setMonths] = useState<{ month: string; minor: number }[] | null>(null);
  useEffect(() => {
    let live = true;
    listGoalMonths(goal.id, today)
      .then((rows) => {
        if (live) setMonths(rows);
      })
      .catch(() => {
        // The history under it says when it could not be read; the bars are only its summary.
        if (live) setMonths(null);
      });
    return () => {
      live = false;
    };
  }, [goal, today]);
  if (!months?.some((m) => m.minor !== 0)) return null;
  const { color } = goalLook(goal);
  const most = Math.max(...months.map((m) => m.minor), 1);
  return (
    <View style={styles.months}>
      {months.map((m, i) => (
        <View
          key={m.month}
          style={styles.month}
          accessible
          accessibilityLabel={`${shortMonth(m.month)}, ${formatMoney(m.minor)}`}
        >
          <View style={styles.barRoom}>
            <View
              style={{
                height: Math.max(3, (Math.max(0, m.minor) / most) * BAR),
                borderRadius: 5,
                backgroundColor:
                  i === months.length - 1
                    ? shade(color, 54, -8)
                    : (blockFill(color) ?? theme.colors.surfaceAlt),
              }}
            />
          </View>
          <Text style={styles.monthName}>{shortMonth(m.month)}</Text>
          <Text style={styles.monthValue} numberOfLines={1} adjustsFontSizeToFit>
            {formatMoney(m.minor)}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    card: {
      borderRadius: theme.radius.lg,
      paddingHorizontal: 12,
      paddingVertical: 10,
      marginBottom: 8,
      backgroundColor: theme.colors.surface,
    },
    try: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
    middle: { flex: 1, minWidth: 0, alignItems: 'center' },
    step: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.surfaceAlt,
    },
    off: { opacity: theme.opacity.disabled },
    figure: {
      fontFamily: theme.font.bodyBold,
      fontSize: 19,
      lineHeight: 24,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    unit: { fontFamily: theme.font.body, fontSize: 13 },
    lands: {
      textAlign: 'center',
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 17,
      color: theme.colors.textSecondary,
    },
    late: { fontFamily: theme.font.bodyBold, color: theme.colors.incomeText },
    bad: { color: theme.colors.warnInk },
    fact: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      columnGap: 10,
      paddingVertical: 7,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.divider,
    },
    factLabel: { fontFamily: theme.font.body, fontSize: 13, color: theme.colors.textSecondary },
    factValue: {
      fontFamily: theme.font.bodyBold,
      fontSize: 13,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    months: {
      flexDirection: 'row',
      gap: 8,
      paddingTop: 10,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.divider,
    },
    month: { flex: 1, minWidth: 0, alignItems: 'center' },
    barRoom: { alignSelf: 'stretch', height: BAR, justifyContent: 'flex-end', marginBottom: 4 },
    monthName: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textSecondary },
    monthValue: {
      fontFamily: theme.font.bodyBold,
      fontSize: 12,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
  })
);
