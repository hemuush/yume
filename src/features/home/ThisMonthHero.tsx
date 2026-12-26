import { useState } from 'react';
import { forecastMinor } from '@/lib/pace';
import { View, Pressable, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import Feather from '@expo/vector-icons/Feather';
import { homeInk as summaryInk } from '@/theme/ink';
import { MonthDial } from './MonthDial';
import { daysInMonthOf } from './dialTicks';
import { SolidFade } from '@/components/SolidFade';
import { ActionSheet } from '@/components/ActionSheet';
import ReanimatedAnimated from 'react-native-reanimated';
import { theme } from '@/constants/theme';
import { formatMoney, formatMoneyDisplay, formatMaskableMoney } from '@/lib/money';
import { haptics } from '@/lib/haptics';
import { ROW_EXIT, PANEL_ENTER } from '@/lib/animation';
import { CountUpAmount } from '@/components/CountUpAmount';
import { JustAddedGlow } from '@/components/JustAddedGlow';
import { usePrivacy } from '@/theme/PrivacyContext';
import { useStacked } from '@/hooks/useStacked';
import { heroSlices, withoutSavings, heroPct, monthBalance } from './heroSlices';
import { daysLeftInMonth, dailyAllowance } from './allowance';
import { HeroLegend, type LegendItem } from './HeroLegend';
import { TodayRow } from './TodayRow';

import { AllowanceTile } from './AllowanceTile';
import { weekdayDayMonth } from '@/lib/dateLabels';
import { styles } from './hero.styles';
import { useHeroTurn, type HeroContent } from './useHeroTurn';
import { Collapsible } from '@/components/Collapsible';
import { WorkingRow } from './WorkingRow';
import { SpendBars } from './SpendBars';
import { HeroActions } from './HeroActions';
import { weekBars, monthBars } from './spendBarData';
import { withPressed } from '@/lib/pressed';

type SliceKey = 'spent' | 'saved' | 'due';

/**
 * Home's compact month card: available money, an inline period footer and calculation disclosure,
 * with entry shortcuts below. Daily allowance and recent spending remain visible. Swipe it sideways
 * to step the period. `displayed` lags `periodKey` so the old figures slide out first; a `runId` guard stops
 * a stale slide overwriting a newer one.
 */
/** About the height of the sum, so it can start opening before it has been measured. */
const WORKING_ESTIMATE = 200;

export function ThisMonthHero({
  periodKey,
  direction,
  renderPeriod,
  onPeriodDisplayed,
  canStepForward,
  onStep,
  incomeMinor,
  spentMinor,
  savingsMinor,
  surplusMinor,
  carryMinor = 0,
  dueMinor = null,
  today = null,
  todaySpentMinor = null,
  pace = null,
  spendingTrend = null,
  onSeeInsights,
  savedExpenseIds,
  billDays,
  streakDays = null,
  onEditGoal,
  onOpenGarden,
}: Omit<HeroContent, 'dueMinor' | 'carryMinor'> & {
  onSeeInsights?: (periodKey: string) => void;
  savedExpenseIds?: string[];
  /** Day numbers of this month with a bill due, marked around the dial. */
  billDays?: number[];
  /** The days in a row under the daily goal, for the garden pill. */
  streakDays?: number | null;
  /** Opens the daily goal sheet; handed what the month allows a day, which the sheet mentions. */
  onEditGoal?: (paceMinor: number | null) => void;
  onOpenGarden?: () => void;
  dueMinor?: number | null;
  carryMinor?: number;
  periodKey: string;
  direction: -1 | 0 | 1;
  /** The period control for a period, given the line to show after its name ("Day 9 of 31"). */
  renderPeriod?: (key: string, line: string) => React.ReactNode;
  onPeriodDisplayed?: (key: string) => void;
  canStepForward: boolean;
  /** -1 for the period before, 1 for the one after. */
  onStep: (dir: -1 | 1) => void;
  /** Today's spend against the daily goal — only when a goal is set and the current period is showing. */
  today?: { spentMinor: number; goalMinor: number } | null;
  /** What went out today (the current period only), shown against the daily figure under the headline. */
  todaySpentMinor?: number | null;
  /** Where this month's spending is heading (monthPace) — the current month only, from the 5th. */
  pace?: { projectedMinor: number; byLabel: string } | null;
}) {
  const { hideAmounts } = usePrivacy();
  const stacked = useStacked();
  const roomy = !useStacked('early');
  const { displayed, slideStyle, rhythmSlideStyle, panHandlers } = useHeroTurn({
    periodKey,
    todaySpentMinor,
    billDays,
    streakDays,
    savedExpenseIds,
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
  // The sum behind "Left after bills", opened from the "still to pay" chip.
  const [showWorking, setShowWorking] = useState(false);
  // A finger is on the control that opens the sum: build it now, so it glides open with the tap.
  const [warmWorking, setWarmWorking] = useState(false);
  // The day picked on the dial: the figure in the middle speaks for it until it is tapped again.
  const [dayPickerOpen, setDayPickerOpen] = useState(false);
  // It keeps the month it was picked in: past midnight on the 1st, "this month" is another one.
  const [selDay, setSelDay] = useState<{ month: string; day: number } | null>(null);
  const toggleWorking = () => {
    haptics.tap();
    setShowWorking((v) => !v);
  };
  // The active view inside the unified card: This Month overview vs This Week rhythm.
  const [showSpending, setShowSpending] = useState(false);
  // Switching views fades the new one in; nothing plays before the first switch (the page’s own fade covers the card).
  const [switched, setSwitched] = useState(false);
  const showingWeek = showSpending && displayed.spendingTrend != null;
  const toggleSpending = () => {
    haptics.tap();
    setSwitched(true);
    setShowSpending((visible) => !visible);
  };
  // The slice of the month picked on the line or in the legend, tied to the period it was picked in.
  const [picked, setPicked] = useState<{ period: string; key: SliceKey } | null>(null);
  // Carry-over joins the pool like income; a carried shortfall only lowers the headline. With "hide savings"
  // on, nothing may reveal savings.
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
  // With no income there is nothing to be left or short of: once something has gone out, the figure is that spending.
  const spentOnly = !slices.hasIncome && displayed.spentMinor > 0;
  const shownFigure = slices.hasIncome || spentOnly;
  const headMinor = spentOnly ? displayed.spentMinor : Math.abs(freeMinor);
  const headNeg = slices.hasIncome && freeMinor < 0;
  // Keep the caption about deductions; the disclosure retains the full income/carryover sum.
  const headCaption = !slices.hasIncome
    ? 'Add income to see what is left'
    : over && !hasDue
      ? 'more went out than came in'
      : displayed.surplusMinor < 0 && !hasDue
        ? 'below zero'
        : `after ${hasDue ? (hideAmounts ? 'deductions and bills' : 'spending, savings and bills') : hideAmounts ? 'deductions' : 'spending and savings'}`;

  // A selected metric explains its figure without replacing the available balance.
  const sliceShown: Record<SliceKey, boolean> = {
    spent: slices.hasIncome && !hideAmounts,
    saved: slices.hasIncome && !hideAmounts && slices.saved > 0,
    due: slices.hasIncome && billsMinor > 0,
  };
  const focus: SliceKey | null =
    picked && picked.period === displayed.periodKey && sliceShown[picked.key] ? picked.key : null;
  const current = displayed.periodKey === 'month:0';
  const figureLabel = spentOnly
    ? current || displayed.periodKey === 'year:0'
      ? 'Spent so far'
      : 'Spent'
    : slices.hasIncome
      ? headLabel
      : 'Left to spend';
  const focused =
    focus === 'spent'
      ? {
          label: current ? 'Spent this month' : 'Spent',
          caption: `${heroPct(slices.spent)} of what you had to spend`,
        }
      : focus === 'saved'
        ? {
            label: current ? 'Saved this month' : 'Saved',
            caption: 'Transfers into savings and investments, minus withdrawals',
          }
        : focus === 'due'
          ? { label: 'Bills still to pay', caption: 'through month end, including arrears' }
          : null;
  const pick = (key: SliceKey) => {
    haptics.tap();
    setPicked((prev) =>
      prev && prev.period === displayed.periodKey && prev.key === key
        ? null
        : { period: displayed.periodKey, key }
    );
  };

  const shownToday = displayed.today;
  const shownPace = displayed.pace;
  const weekMode = displayed.spendingTrend?.mode !== 'month';
  const trendTotalMinor = displayed.spendingTrend
    ? (weekMode ? weekBars : monthBars)(displayed.spendingTrend.daily, displayed.spendingTrend.today).reduce(
        (sum, bar) => sum + bar.totalMinor,
        0
      )
    : 0;

  // The current month also gets a day-of-month tick on its line and what can be spent a day from here on.
  const now = new Date();
  const isCurrentMonth = displayed.periodKey === 'month:0';
  const daysLeft = daysLeftInMonth(now);
  const perDayMinor =
    isCurrentMonth && slices.hasIncome && !over ? dailyAllowance(freeMinor, daysLeft) : null;
  const shownTodaySpend = isCurrentMonth && slices.hasIncome ? (displayed.todaySpentMinor ?? null) : null;
  const todayBudgetMinor =
    shownTodaySpend == null ? null : (dailyAllowance(freeMinor + shownTodaySpend, daysLeft + 1) ?? 0);
  const legend: LegendItem[] = !slices.hasIncome
    ? []
    : [
        {
          key: 'spent',
          label: 'Spent',
          color: summaryInk.tick,
          minor: displayed.spentMinor,
          share: hideAmounts ? undefined : heroPct(slices.spent),
          onPress: hideAmounts ? undefined : () => pick('spent'),
          selected: focus === 'spent',
          hint: 'Shows the spending share',
        },
        ...(!hideAmounts && slices.saved > 0
          ? [
              {
                key: 'saved',
                label: 'Saved',
                color: theme.colors.slice.saved,
                minor: displayed.savingsMinor,
                share: heroPct(slices.saved),
                onPress: () => pick('saved'),
                selected: focus === 'saved',
                hint: 'Explains what was saved in this period',
              },
            ]
          : []),
        ...(displayed.dueMinor != null && billsMinor > 0
          ? [
              {
                key: 'due',
                label: 'Bills left',
                color: theme.colors.slice.due,
                minor: billsMinor,
                share: hideAmounts ? undefined : heroPct(slices.due ?? 0),
                onPress: () => {
                  // Bills left also opens the sum behind the figure. It only closes the sum when it closes its own
                  // pick: a sum already opened from "How it adds up" stays open.
                  const closing = focus === 'due' && showWorking;
                  if (focus !== 'due' || closing) pick('due');
                  else haptics.tap();
                  setShowWorking(!closing);
                },
                expanded: showWorking,
                selected: focus === 'due',
                hint: 'Shows how this adds up',
              },
            ]
          : []),
      ];

  const dial = displayed.spendingTrend != null;
  const balanceInDial = dial && !stacked;
  const dayOf = displayed.spendingTrend ? Number(displayed.spendingTrend.today.slice(8, 10)) : 0;
  const monthDays = displayed.spendingTrend ? daysInMonthOf(displayed.spendingTrend.today) : 0;
  const monthProgress = isCurrentMonth
    ? `Day ${dayOf} of ${monthDays}`
    : !displayed.periodKey.startsWith('year:')
      ? 'Whole month'
      : displayed.periodKey === 'year:0'
        ? 'Year so far'
        : 'Whole year';
  const dialMonth = displayed.spendingTrend?.today.slice(0, 7) ?? '';
  const picked_day = selDay && selDay.month === dialMonth ? selDay.day : null;
  const dayIso =
    picked_day != null && displayed.spendingTrend
      ? `${displayed.spendingTrend.today.slice(0, 8)}${String(picked_day).padStart(2, '0')}`
      : null;
  const spentOnDay = (iso: string) =>
    (displayed.spendingTrend?.daily ?? []).reduce((sum, d) => (d.date === iso ? sum + d.totalMinor : sum), 0);
  const daySpent = dayIso ? spentOnDay(dayIso) : 0;
  const dayName = (iso: string) => weekdayDayMonth(iso);
  const dayLabel = (day: number) => {
    const iso = `${displayed.spendingTrend?.today.slice(0, 8)}${String(day).padStart(2, '0')}`;
    const label = dayName(iso);
    const bill = displayed.billDays?.includes(day) ? ', bill due' : '';
    return hideAmounts ? `${label}${bill}` : `${label}, ${formatMoney(spentOnDay(iso))} spent${bill}`;
  };
  const centreLabel = dayIso ? dayName(dayIso) : figureLabel;
  const centreAmount = dayIso ? formatMoney(daySpent) : formatMoney(headMinor);
  const centreCaption = dayIso
    ? daySpent > 0
      ? 'spent that day · tap to go back'
      : 'nothing spent · tap to go back'
    : perDayMinor != null
      ? `≈ ${formatMoney(perDayMinor)} a day · ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left`
      : headCaption;
  // The figure shrinks a step as it grows, so a long amount stays inside the ring.
  const centreFont =
    centreAmount.length <= 7 ? 30 : centreAmount.length === 8 ? 27 : centreAmount.length === 9 ? 24 : 21;
  const figure = (
    <Pressable
      disabled={!slices.hasIncome && !dayIso}
      onPressIn={dayIso ? undefined : () => setWarmWorking(true)}
      onPress={dayIso ? () => setSelDay(null) : toggleWorking}
      style={withPressed([
        styles.figureValue,
        dial && styles.balanceValue,
        balanceInDial && styles.dialBalance,
      ])}
      accessible
      accessibilityRole={slices.hasIncome || dayIso ? 'button' : undefined}
      accessibilityState={slices.hasIncome && !dayIso ? { expanded: showWorking } : undefined}
      accessibilityLabel={
        dayIso
          ? `${centreLabel}, ${centreAmount} spent. Tap to go back`
          : shownFigure
            ? `${figureLabel}, ${formatMoney(headMinor)}, ${headCaption}`
            : headCaption
      }
      accessibilityHint={slices.hasIncome && !dayIso ? 'How it adds up' : undefined}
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
      <Text style={[styles.balanceLabel, balanceInDial && styles.dialLabel]}>{centreLabel}</Text>
      {dayIso ? (
        <Text style={[styles.headValue, balanceInDial && styles.dialAmount, { fontSize: centreFont }]}>
          {centreAmount}
        </Text>
      ) : shownFigure ? (
        <CountUpAmount
          key={displayed.periodKey}
          minor={headMinor}
          style={[
            styles.headValue,
            balanceInDial && styles.dialAmount,
            balanceInDial && { fontSize: centreFont },
            headNeg && styles.headValueNeg,
          ]}
          numberOfLines={stacked ? undefined : 1}
          adjustsFontSizeToFit={!stacked}
          minimumFontScale={0.75}
        />
      ) : (
        <Text style={styles.headValue}>—</Text>
      )}
      {balanceInDial && <Text style={styles.dialCaption}>{centreCaption}</Text>}
    </Pressable>
  );

  const beside = roomy && legend.length > 0;
  // Today's goal line stays under the week view too, so the Add buttons below it do not move.
  const hasTodayRow = isCurrentMonth && !!onEditGoal && !!onOpenGarden;
  const allowance = (
    <>
      {isCurrentMonth && onEditGoal && onOpenGarden ? (
        <>
          {/* With a goal, the row below speaks for today; without one the month’s allowance stays. */}
          {shownToday == null && (perDayMinor != null || shownTodaySpend != null) && (
            <AllowanceTile
              perDayMinor={perDayMinor}
              daysLeft={daysLeft}
              todaySpentMinor={shownTodaySpend}
              todayBudgetMinor={todayBudgetMinor}
            />
          )}
          <TodayRow
            goalMinor={shownToday?.goalMinor ?? null}
            spentMinor={shownToday?.spentMinor ?? 0}
            streakDays={displayed.streakDays ?? null}
            onEditGoal={() => onEditGoal(perDayMinor)}
            onOpenGarden={onOpenGarden}
          />
        </>
      ) : perDayMinor != null || shownTodaySpend != null ? (
        <AllowanceTile
          perDayMinor={perDayMinor}
          daysLeft={daysLeft}
          todaySpentMinor={shownTodaySpend}
          todayBudgetMinor={todayBudgetMinor}
        />
      ) : balanceInDial ? null : (
        // Inside the ring the caption is already said under the figure.
        <Text style={styles.figureCaption} accessibilityElementsHidden importantForAccessibility="no">
          {headCaption}
        </Text>
      )}
    </>
  );
  const linkRow = (displayed.spendingTrend || dial || onSeeInsights) && (
    <View style={styles.linkRow}>
      {displayed.spendingTrend && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={weekMode ? 'Last 7 days' : 'By week'}
          onPress={toggleSpending}
          style={withPressed(styles.linkChip)}
        >
          <Feather name="bar-chart-2" size={15} color={summaryInk.link} />
          <Text style={styles.linkChipText}>{weekMode ? 'Last 7 days' : 'By week'}</Text>
        </Pressable>
      )}
      {dial && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={dayIso ? 'Change day, ' + centreLabel : 'Choose day'}
          accessibilityState={{ expanded: dayPickerOpen }}
          onPress={() => setDayPickerOpen(true)}
          style={withPressed([styles.linkChip, dayIso && styles.activeDay])}
        >
          <Feather name="calendar" size={15} color={summaryInk.link} />
          <Text style={styles.linkChipText}>{dayIso ? 'Day ' + picked_day : 'Choose day'}</Text>
        </Pressable>
      )}
      {onSeeInsights && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="See spending insights"
          onPress={() => onSeeInsights(displayed.periodKey)}
          style={withPressed(styles.linkChip)}
        >
          <Feather name="pie-chart" size={15} color={summaryInk.link} />
          <Text style={styles.linkChipText}>Insights</Text>
        </Pressable>
      )}
    </View>
  );

  return (
    <View>
      <View style={[styles.card, styles.surface]}>
        <View style={styles.bar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Previous period"
            onPress={() => onStep(-1)}
            style={withPressed(styles.step)}
          >
            <Feather name="chevron-left" size={20} color={summaryInk.secondary} />
          </Pressable>
          {renderPeriod?.(displayed.periodKey, monthProgress)}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Next period"
            accessibilityState={{ disabled: !canStepForward }}
            disabled={!canStepForward}
            onPress={() => onStep(1)}
            style={withPressed([styles.step, !canStepForward && styles.stepOff])}
          >
            <Feather name="chevron-right" size={20} color={summaryInk.secondary} />
          </Pressable>
        </View>

        <View>
          <View
            style={showingWeek && styles.hidden}
            accessibilityElementsHidden={showingWeek}
            importantForAccessibility={showingWeek ? 'no-hide-descendants' : 'auto'}
          >
            <ReanimatedAnimated.View style={[styles.body, slideStyle]} {...panHandlers}>
              <View style={dial ? styles.dialFigure : styles.figure}>
                {displayed.savedExpenseIds && (
                  <JustAddedGlow ids={displayed.savedExpenseIds} surface="homeBalance" />
                )}
                {dial && displayed.spendingTrend ? (
                  <>
                    <View
                      style={[styles.dialTop, beside && styles.dialInline, stacked && styles.dialTopStacked]}
                    >
                      {!balanceInDial && figure}
                      <MonthDial
                        daily={displayed.spendingTrend.daily}
                        today={displayed.spendingTrend.today}
                        billDays={displayed.billDays}
                        currentMonth={isCurrentMonth}
                        progressLabel={monthProgress}
                        balance={balanceInDial ? figure : undefined}
                        selectedDay={picked_day}
                        onSelectDay={(day) => {
                          haptics.tap();
                          setSelDay((prev) =>
                            prev && prev.month === dialMonth && prev.day === day
                              ? null
                              : { month: dialMonth, day }
                          );
                        }}
                        dayLabel={dayLabel}
                      />
                      {beside && <HeroLegend items={legend} beside />}
                    </View>
                    {!beside && legend.length > 0 && <HeroLegend items={legend} />}
                  </>
                ) : (
                  <View style={[styles.figureTop, stacked && styles.figureTopStacked]}>{figure}</View>
                )}
              </View>
              {!dial && legend.length > 0 && <HeroLegend items={legend} />}
              {focused && (
                <ReanimatedAnimated.View key={focus} entering={PANEL_ENTER} exiting={ROW_EXIT}>
                  <Text style={styles.headCaption}>
                    {focused.label} · {focused.caption}
                  </Text>
                </ReanimatedAnimated.View>
              )}
            </ReanimatedAnimated.View>
          </View>

          {/* WEEK VIEW CONTENT */}
          {displayed.spendingTrend && (
            <View
              style={!showingWeek && styles.hidden}
              accessibilityElementsHidden={!showingWeek}
              importantForAccessibility={showingWeek ? 'auto' : 'no-hide-descendants'}
            >
              <ReanimatedAnimated.View style={rhythmSlideStyle} {...panHandlers}>
                {weekMode && (
                  <Text style={styles.weekTitle}>{formatMoney(trendTotalMinor)} spent in 7 days</Text>
                )}
                <SpendBars
                  daily={displayed.spendingTrend.daily}
                  today={displayed.spendingTrend.today}
                  periodMode={displayed.spendingTrend.mode}
                  goalMinor={shownToday?.goalMinor ?? null}
                  todaySpentMinor={shownToday?.spentMinor ?? null}
                />
              </ReanimatedAnimated.View>
              <View style={styles.footer}>
                <Pressable
                  accessibilityRole="button"
                  onPress={toggleSpending}
                  style={withPressed(styles.howLink)}
                >
                  <Feather name="arrow-left" size={14} color={theme.colors.link} />
                  <Text style={styles.howLinkText}>Overview</Text>
                </Pressable>
                {onSeeInsights && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={weekMode ? 'Insights, last 7 days' : 'Insights, spending by week'}
                    onPress={() => onSeeInsights(displayed.periodKey)}
                    style={withPressed(styles.insightsLink)}
                  >
                    <Text style={styles.insightsText}>Insights</Text>
                    <Feather name="arrow-up-right" size={14} color={theme.colors.link} />
                  </Pressable>
                )}
              </View>
            </View>
          )}
          {/* Fades in whichever view a switch brings in, as a sheet of the card’s colour lifting off it. */}
          <SolidFade
            key={showingWeek ? 'week' : 'overview'}
            play={switched}
            coverColor={theme.colors.home.surface}
            pointerEvents="none"
            style={StyleSheet.absoluteFill}
          />
        </View>
        {!showingWeek && linkRow}
        {!showingWeek && slices.hasIncome && (
          <>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="How it adds up"
              accessibilityState={{ expanded: showWorking }}
              onPressIn={() => setWarmWorking(true)}
              onPress={toggleWorking}
              style={withPressed(styles.breakdown)}
            >
              <Text style={styles.breakdownText}>{showWorking ? 'Hide breakdown' : 'How it adds up'}</Text>
              <Feather
                name={showWorking ? 'chevron-up' : 'chevron-down'}
                color={summaryInk.secondary}
                size={14}
              />
            </Pressable>
            {/* Opens by its own height, so the rows below move with it and never cross it. */}
            <Collapsible open={showWorking} warm={warmWorking} estimate={WORKING_ESTIMATE}>
              <View style={[styles.working, styles.workingLast]}>
                {!hideAmounts && <WorkingRow label="Income" value={formatMoney(displayed.incomeMinor)} />}
                {!hideAmounts && displayed.carryMinor !== 0 && (
                  <WorkingRow
                    label="Carried over"
                    value={`${displayed.carryMinor < 0 ? '−' : '+'}${formatMoney(Math.abs(displayed.carryMinor))}`}
                  />
                )}
                <WorkingRow
                  label="Spent"
                  value={`${displayed.spentMinor < 0 ? '+' : '−'}${formatMoney(Math.abs(displayed.spentMinor))}`}
                />
                <WorkingRow
                  label="Saved"
                  value={
                    hideAmounts
                      ? `−${formatMaskableMoney(0, { masked: true })}`
                      : `${displayed.savingsMinor < 0 ? '+' : '−'}${formatMoney(Math.abs(displayed.savingsMinor))}`
                  }
                />
                <WorkingRow label="Left to spend" value={formatMoneyDisplay(displayed.surplusMinor)} total />
                {hasDue && (
                  <>
                    <WorkingRow label="Still to pay" value={`−${formatMoney(billsMinor)}`} due />
                    <WorkingRow label="Left after bills" value={formatMoneyDisplay(freeMinor)} total />
                  </>
                )}
                {shownPace && (
                  <WorkingRow
                    label={`Likely spent by ${shownPace.byLabel}`}
                    value={`about ${formatMoney(forecastMinor(shownPace.projectedMinor, displayed.spentMinor))}`}
                  />
                )}
              </View>
            </Collapsible>
          </>
        )}
      </View>
      {(!showingWeek || hasTodayRow) && <View style={styles.card}>{allowance}</View>}
      <HeroActions />
      {dayPickerOpen && dial && (
        <ActionSheet
          visible
          title="Choose day"
          onClose={() => setDayPickerOpen(false)}
          items={[
            ...(picked_day == null
              ? []
              : [{ key: 'month', label: 'Month overview', onPress: () => setSelDay(null) }]),
            ...Array.from({ length: dayOf }, (_, index) => {
              const day = dayOf - index;
              return {
                key: String(day),
                label: dayLabel(day),
                icon: picked_day === day ? ('check' as const) : undefined,
                onPress: () => setSelDay({ month: dialMonth, day }),
              };
            }),
          ]}
        />
      )}
    </View>
  );
}
