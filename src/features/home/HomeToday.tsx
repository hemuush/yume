import { useCallback } from 'react';
import { View, StyleSheet } from 'react-native';
import { Section } from '@/components/Section';
import { SCREEN } from '@/components/screenStyles';
import { useStacked } from '@/hooks/useStacked';
import { themedStyles } from '@/theme/themedStyles';
import { usePrivacy } from '@/theme/PrivacyContext';
import { AllowanceTile } from './AllowanceTile';
import { TodayRow } from './TodayRow';
import { daysLeftInMonth, dailyAllowance } from './allowance';
import { heroMoney, type HeroMoneyInput } from './heroMoney';

/**
 * Home's last block, the current month only: today against the daily goal, with Suu's garden. With no goal, what the
 * month allows is what today is set against.
 */
export function HomeToday({
  money,
  todaySpentMinor,
  everydaySpentMinor,
  goalMinor,
  streakDays,
  onEditGoal,
  onOpenGarden,
}: {
  money: HeroMoneyInput;
  /** All that went out today, set against the daily goal. */
  todaySpentMinor: number;
  /** Today's everyday spending, set against what the month allows a day (no goal set). */
  everydaySpentMinor: number;
  /** The daily goal, or null until one is set. */
  goalMinor: number | null;
  /** The days in a row under the goal. */
  streakDays: number | null;
  /** Opens the daily goal sheet; handed what the month allows a day, which the sheet mentions. */
  onEditGoal: (paceMinor: number | null) => void;
  onOpenGarden: () => void;
}) {
  const { hideAmounts } = usePrivacy();
  const stacked = useStacked();
  const { slices, over, freeMinor } = heroMoney(money, hideAmounts);
  const daysLeft = daysLeftInMonth(new Date());
  const perDayMinor = slices.hasIncome && !over ? dailyAllowance(freeMinor, daysLeft) : null;
  const shownTodaySpend = slices.hasIncome ? everydaySpentMinor : null;
  const todayBudgetMinor =
    shownTodaySpend == null ? null : (dailyAllowance(freeMinor + shownTodaySpend, daysLeft + 1) ?? 0);
  const editGoal = useCallback(() => onEditGoal(perDayMinor), [onEditGoal, perDayMinor]);
  // The row says what today can still take; at large text the allowance keeps its own lines.
  const todayInRow = !stacked && shownTodaySpend != null;
  return (
    <Section compact title="Today" onSeeAll={onOpenGarden} actionLabel="Suu’s garden">
      <View style={styles.content}>
        {/* With a goal, the row speaks for today; without one the month’s allowance stays. */}
        {goalMinor == null && !todayInRow && (perDayMinor != null || shownTodaySpend != null) && (
          <AllowanceTile
            perDayMinor={perDayMinor}
            daysLeft={daysLeft}
            todaySpentMinor={shownTodaySpend}
            todayBudgetMinor={todayBudgetMinor}
          />
        )}
        <TodayRow
          goalMinor={goalMinor}
          spentMinor={todaySpentMinor}
          streakDays={streakDays}
          onEditGoal={editGoal}
          onOpenGarden={onOpenGarden}
          free={todayInRow ? { spentMinor: shownTodaySpend, budgetMinor: todayBudgetMinor ?? 0 } : null}
        />
      </View>
    </Section>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({ content: { marginHorizontal: SCREEN.gutter, rowGap: 12 } })
);
