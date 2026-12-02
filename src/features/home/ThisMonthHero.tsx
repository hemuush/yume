import { useEffect, useState } from 'react';
import { View, Pressable } from 'react-native';
import { Text } from '@/components/Text';
import Feather from '@expo/vector-icons/Feather';
import ReanimatedAnimated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { theme } from '@/constants/theme';
import { formatMoney, formatMaskableMoney } from '@/lib/money';
import { haptics } from '@/lib/haptics';
import { ROW_LAYOUT, ROW_EXIT, PANEL_ENTER, MOTION, timing } from '@/lib/animation';
import { CountUpAmount } from '@/components/CountUpAmount';
import { JustAddedGlow } from '@/components/JustAddedGlow';
import { usePrivacy } from '@/theme/PrivacyContext';
import { useStacked } from '@/hooks/useStacked';
import { periodRange, type PeriodCursor } from '@/lib/period';
import { toLocalIsoDate } from '@/lib/date';
import { heroSlices, withoutSavings, monthBalance, heroPct } from './heroSlices';
import { daysLeftInMonth, dailyAllowance, dailyGoalLine } from './allowance';
import { AllowanceTile } from './AllowanceTile';
import { styles } from './hero.styles';
import { useHeroTurn, type HeroContent } from './useHeroTurn';
import { WorkingRow } from './WorkingRow';
import { HeroActions } from './HeroActions';
import { MonthLine } from './MonthLine';
import { buildMonthCurve, paceGap } from './monthCurve';
import { withPressed } from '@/lib/pressed';

function cursorOf(periodKey: string): PeriodCursor {
  const [kind, offset] = periodKey.split(':');
  return { granularity: kind === 'year' ? 'year' : 'month', offset: Number(offset) };
}

/**
 * Home's month card: what is free to use after bills, what is left today, and the month's spending as one line
 * (running total, even pace, forecast, today). The figure opens the sum behind it. Swipe the figure sideways to step
 * the period. `displayed` lags `periodKey` so the old figures slide out first; a `runId` guard stops a stale slide
 * overwriting a newer one.
 */
export function ThisMonthHero({
  periodKey,
  direction,
  onPeriodDisplayed,
  canStepForward,
  onStep,
  incomeMinor,
  spentMinor,
  savingsMinor,
  surplusMinor,
  carryMinor = 0,
  dueMinor = null,
  todaySpentMinor = null,
  today = null,
  pace = null,
  recaps = [],
  spendingTrend = null,
  onSeeInsights,
  savedExpenseIds,
}: Omit<HeroContent, 'dueMinor' | 'carryMinor'> & {
  onSeeInsights?: (periodKey: string) => void;
  savedExpenseIds?: string[];
  dueMinor?: number | null;
  carryMinor?: number;
  periodKey: string;
  direction: -1 | 0 | 1;
  onPeriodDisplayed?: (key: string) => void;
  canStepForward: boolean;
  /** -1 for the period before, 1 for the one after. */
  onStep: (dir: -1 | 1) => void;
  /** Today's outgoing spend against the daily goal: only when a goal is set and the current period is showing. */
  today?: { spentMinor: number; goalMinor: number } | null;
  /** What went out today (the current period only), shown against the daily figure under the headline. */
  todaySpentMinor?: number | null;
  recaps?: { key: string; label: string; onPress: () => void }[];
  /** Where this month's spending is heading (monthPace): the current month only, from the 5th. */
  pace?: { projectedMinor: number; byLabel: string } | null;
}) {
  const { hideAmounts } = usePrivacy();
  const stacked = useStacked();
  const { displayed, slideStyle, panHandlers } = useHeroTurn({
    periodKey,
    direction,
    incomeMinor,
    spentMinor,
    savingsMinor,
    surplusMinor,
    carryMinor,
    dueMinor,
    today,
    pace,
    spendingTrend,
    onPeriodDisplayed,
    canStepForward,
    onStep,
  });
  // The sum behind the figure, opened from the figure or the link under it.
  const [showWorking, setShowWorking] = useState(false);
  const toggleWorking = () => {
    haptics.tap();
    setShowWorking((v) => !v);
  };
  // The chevron turns over as the sum opens, rather than swapping for another icon.
  const turn = useSharedValue(0);
  useEffect(() => {
    turn.set(withTiming(showWorking ? 180 : 0, timing(MOTION.quick)));
  }, [showWorking, turn]);
  const chevronStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get()}deg` }] }));

  // Carry-over joins the pool like income; a carried shortfall only lowers the headline. With "hide savings" on,
  // nothing may reveal savings.
  const poolMinor = displayed.incomeMinor + Math.max(0, displayed.carryMinor);
  const billsMinor = displayed.dueMinor ?? 0;
  const full = heroSlices(poolMinor, displayed.spentMinor, displayed.savingsMinor, billsMinor);
  const slices = hideAmounts ? withoutSavings(full) : full;
  const {
    over,
    hasDue,
    freeMinor,
    label: headLabel,
  } = monthBalance(displayed.surplusMinor, billsMinor, slices);
  const headMinor = Math.abs(freeMinor);
  const headNeg = freeMinor < 0;
  const headCaption = !slices.hasIncome
    ? 'Add income to see what is left'
    : over && !hasDue
      ? 'more went out than came in'
      : displayed.surplusMinor < 0 && !hasDue
        ? 'below zero'
        : `after ${hasDue ? (hideAmounts ? 'deductions and bills' : 'spending, savings and bills') : hideAmounts ? 'deductions' : 'spending and savings'}`;

  // The current month also gets what can be spent a day from here on, and today against it.
  const now = new Date();
  const isCurrentMonth = displayed.periodKey === 'month:0';
  const daysLeft = daysLeftInMonth(now);
  const perDayMinor =
    isCurrentMonth && slices.hasIncome && !over ? dailyAllowance(freeMinor, daysLeft) : null;
  const shownTodaySpend = isCurrentMonth && slices.hasIncome ? todaySpentMinor : null;
  const todayBudgetMinor =
    shownTodaySpend == null ? null : (dailyAllowance(freeMinor + shownTodaySpend, daysLeft + 1) ?? 0);

  // The month line: a month's running total against what it has to spend (what went out plus what is still free).
  const cursor = cursorOf(displayed.periodKey);
  const range = cursor.granularity === 'month' ? periodRange(cursor, now) : null;
  const curve =
    range && displayed.spendingTrend
      ? buildMonthCurve(displayed.spendingTrend.daily, range.start, range.end, toLocalIsoDate(now))
      : null;
  const spendableMinor = slices.hasIncome ? displayed.spentMinor + Math.max(0, freeMinor) : null;
  const goal =
    isCurrentMonth && displayed.today
      ? dailyGoalLine(displayed.today.spentMinor, displayed.today.goalMinor)
      : null;
  const gap =
    curve && curve.current && spendableMinor != null
      ? paceGap(displayed.spentMinor, spendableMinor, curve.lastDay, curve.daysInMonth)
      : null;

  return (
    <ReanimatedAnimated.View layout={ROW_LAYOUT} style={styles.card}>
      <ReanimatedAnimated.View style={slideStyle} {...panHandlers}>
        <View style={styles.figure}>
          {savedExpenseIds && <JustAddedGlow ids={savedExpenseIds} surface="homeBalance" />}
          <Text style={styles.headLabel}>{headLabel}</Text>
          <Pressable
            disabled={!slices.hasIncome}
            onPress={toggleWorking}
            style={withPressed(styles.figureValue)}
            accessible
            accessibilityRole={slices.hasIncome ? 'button' : undefined}
            accessibilityState={slices.hasIncome ? { expanded: showWorking } : undefined}
            accessibilityLabel={
              slices.hasIncome ? `${headLabel}, ${formatMoney(headMinor)}, ${headCaption}` : headCaption
            }
            accessibilityHint={slices.hasIncome ? 'How it adds up' : undefined}
            // The swipe, for a screen reader: swipe up or down on the figure to step the period.
            accessibilityActions={[
              { name: 'decrement', label: 'Previous period' },
              ...(canStepForward ? [{ name: 'increment', label: 'Next period' }] : []),
            ]}
            onAccessibilityAction={(e) => {
              if (e.nativeEvent.actionName === 'decrement') onStep(-1);
              else if (e.nativeEvent.actionName === 'increment' && canStepForward) onStep(1);
            }}
          >
            {slices.hasIncome ? (
              <CountUpAmount
                key={displayed.periodKey}
                minor={headMinor}
                style={[styles.headValue, headNeg && styles.headValueNeg]}
                numberOfLines={stacked ? undefined : 1}
                adjustsFontSizeToFit={!stacked}
                minimumFontScale={0.7}
              />
            ) : (
              <Text style={styles.headValue}>—</Text>
            )}
          </Pressable>

          {perDayMinor != null || shownTodaySpend != null ? (
            <AllowanceTile
              perDayMinor={perDayMinor}
              daysLeft={daysLeft}
              todaySpentMinor={shownTodaySpend}
              todayBudgetMinor={todayBudgetMinor}
            />
          ) : (
            <Text style={styles.figureCaption} accessibilityElementsHidden importantForAccessibility="no">
              {headCaption}
            </Text>
          )}
          {goal && (
            <Text style={[styles.pace, goal.over ? styles.paceAhead : styles.goalLeft]}>{goal.text}</Text>
          )}
          {gap != null && Math.abs(gap) >= 100 && (
            <Text style={[styles.pace, gap > 0 ? styles.paceAhead : styles.paceUnder]}>
              {gap > 0
                ? `${formatMoney(gap)} ahead of an even pace`
                : `${formatMoney(-gap)} under an even pace`}
            </Text>
          )}

          {slices.hasIncome && (
            <View style={styles.links}>
              <Pressable
                onPress={toggleWorking}
                accessibilityRole="button"
                accessibilityState={{ expanded: showWorking }}
                accessibilityLabel="How it adds up"
                style={withPressed(styles.howLink)}
              >
                <Text style={styles.howLinkText}>How it adds up</Text>
                <ReanimatedAnimated.View style={chevronStyle}>
                  <Feather name="chevron-down" size={15} color={theme.colors.link} />
                </ReanimatedAnimated.View>
              </Pressable>
              {!curve && onSeeInsights && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="See spending insights"
                  onPress={() => onSeeInsights(displayed.periodKey)}
                  style={withPressed(styles.howLink)}
                >
                  <Text style={styles.howLinkText}>Insights</Text>
                  <Feather name="arrow-up-right" size={14} color={theme.colors.link} />
                </Pressable>
              )}
            </View>
          )}
        </View>

        {/* Under the figure that opens it, so what was tapped stays where the finger is. */}
        {slices.hasIncome && showWorking && (
          <ReanimatedAnimated.View entering={PANEL_ENTER} exiting={ROW_EXIT} style={styles.working}>
            {!hideAmounts && <WorkingRow label="Income" value={formatMoney(displayed.incomeMinor)} />}
            {!hideAmounts && displayed.carryMinor !== 0 && (
              <WorkingRow
                label="Carried over"
                value={`${displayed.carryMinor < 0 ? '−' : '+'}${formatMoney(Math.abs(displayed.carryMinor))}`}
              />
            )}
            <WorkingRow label="Spent" value={`−${formatMoney(displayed.spentMinor)}`} />
            <WorkingRow
              label="Saved"
              value={
                hideAmounts
                  ? `−${formatMaskableMoney(0, { masked: true })}`
                  : `${displayed.savingsMinor < 0 ? '+' : '−'}${formatMoney(Math.abs(displayed.savingsMinor))}`
              }
            />
            <WorkingRow label="Left to spend" value={formatMoney(displayed.surplusMinor)} total />
            {hasDue && (
              <>
                <WorkingRow label="Still to pay" value={`−${formatMoney(billsMinor)}`} due />
                <WorkingRow label="Left after bills" value={formatMoney(freeMinor)} total />
              </>
            )}
            {displayed.pace && (
              <WorkingRow
                label={`Likely spent by ${displayed.pace.byLabel}`}
                value={`about ${formatMoney(Math.round(displayed.pace.projectedMinor / 10000) * 10000)}`}
              />
            )}
            {displayed.today && isCurrentMonth && (
              <>
                <WorkingRow label="Daily limit" value={formatMoney(displayed.today.goalMinor)} total />
                <WorkingRow
                  label="Expenses today"
                  value={`−${formatMoney(Math.max(0, displayed.today.spentMinor))}`}
                />
                <Text style={styles.workingNote}>
                  Refunds and income do not refill your daily limit. Transfers are excluded.
                </Text>
              </>
            )}
            {!hideAmounts && (
              <Text style={styles.workingNote}>
                {`Spent is ${heroPct(slices.spent)} of what you had to spend.`}
                {slices.saved > 0
                  ? ' Saved is transfers into savings and investments, minus withdrawals.'
                  : ''}
              </Text>
            )}
            {recaps.map((recap) => (
              <Pressable
                key={recap.key}
                onPress={recap.onPress}
                accessibilityRole="button"
                accessibilityLabel={`View ${recap.label} recap`}
                style={withPressed(styles.link)}
              >
                <Text style={styles.linkText}>View {recap.label} recap →</Text>
              </Pressable>
            ))}
          </ReanimatedAnimated.View>
        )}

        {curve && (
          <MonthLine
            curve={curve}
            spendableMinor={spendableMinor}
            forecast={curve.current ? (displayed.pace ?? null) : null}
          />
        )}
      </ReanimatedAnimated.View>
      <HeroActions />
    </ReanimatedAnimated.View>
  );
}
