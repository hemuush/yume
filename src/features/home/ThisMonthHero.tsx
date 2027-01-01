import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import Feather from '@expo/vector-icons/Feather';
import { homeInk as summaryInk } from '@/theme/ink';
import { MonthDial, MONTH_DIAL_SIZE, useBalanceDialSize, useSideDialSize } from './MonthDial';
import { daysInMonthOf } from './dialDays';
import { SoftLight } from '@/components/SoftLight';
import { SolidFade } from '@/components/SolidFade';
import { ActionSheet } from '@/components/ActionSheet';
import ReanimatedAnimated from 'react-native-reanimated';
import { theme } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import { haptics } from '@/lib/haptics';
import { DURATIONS } from '@/lib/motionTimings';
import { Collapsible } from '@/components/Collapsible';
import { JustAddedGlow } from '@/components/JustAddedGlow';
import { usePrivacy } from '@/theme/PrivacyContext';
import { useStacked } from '@/hooks/useStacked';
import { heroSlices, withoutSavings, monthBalance } from './heroSlices';
import { sharePct } from '@/lib/format';
import { daysLeftInMonth, dailyAllowance } from './allowance';
import { HeroLegend, type LegendItem } from './HeroLegend';
import { TodayRow } from './TodayRow';
import { AllowanceTile } from './AllowanceTile';
import { weekdayDayMonth } from '@/lib/dateLabels';
import { styles } from './hero.styles';
import { useHeroTurn, type HeroContent } from './useHeroTurn';
import { useSpentBefore, type SpentBefore } from './useSpentBefore';
import { HeroFigure } from './HeroFigure';
import { HeroLinks } from './HeroLinks';
import { HeroSum } from './HeroSum';
import { SpendBars } from './SpendBars';
import { HeroActions } from './HeroActions';
import { weekBars } from './spendBarData';
import { withPressed } from '@/lib/pressed';

// Neither changes when a figure is picked or the sum is opened, so neither is drawn again for it.
const Bars = memo(SpendBars);
const EntryButtons = memo(HeroActions);

type SliceKey = 'spent' | 'saved' | 'due';

/** What a picked figure means, opening under the card's figures. The last line stays in it while it closes. */
function FocusCaption({ text, before }: { text: string | null; before: SpentBefore | null }) {
  const [shown, setShown] = useState({ text, before });
  if (text && (text !== shown.text || before !== shown.before)) setShown({ text, before });
  return (
    <Collapsible open={!!text}>
      <Text style={styles.headCaption}>{shown.text}</Text>
      {shown.before && (
        <Text style={[styles.headCaption, shown.before.less ? styles.beforeLess : styles.beforeMore]}>
          {shown.before.text}
        </Text>
      )}
    </Collapsible>
  );
}

/**
 * The top of Home: the month as a ring around what is left, a tile with its figures, its links and the sum they open,
 * then the entry shortcuts and today's goal. Swipe it sideways to step the period. `displayed` lags `periodKey` so the
 * old figures slide out first (see useHeroTurn).
 */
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
  olderMinor = 0,
  goalsMinor = 0,
  comingMinor = 0,
  laterInMinor = 0,
  refundOverMinor = 0,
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
  onDialHold,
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
  /** True while a finger is reading days off the dial, so the page can stop scrolling under it. */
  onDialHold?: (held: boolean) => void;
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
  const balanceDialSize = useBalanceDialSize();
  const sideDialSize = useSideDialSize() ?? undefined;
  const { displayed, slideStyle, figuresSlideStyle, rhythmSlideStyle, panHandlers } = useHeroTurn({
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
    olderMinor,
    goalsMinor,
    comingMinor,
    laterInMinor,
    refundOverMinor,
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
  // A day read by holding the dial goes back to the balance shortly after the finger lifts.
  const linger = useRef<ReturnType<typeof setTimeout>>(undefined);
  const stopLinger = () => clearTimeout(linger.current);
  useEffect(() => () => clearTimeout(linger.current), []);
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
  // With nothing else to spend from, money taken out of savings is what there is.
  const poolMinor =
    displayed.incomeMinor + Math.max(0, displayed.carryMinor) || Math.max(0, -displayed.savingsMinor);
  const billsMinor = displayed.dueMinor ?? 0;
  const full = heroSlices(poolMinor, displayed.spentMinor, displayed.savingsMinor, billsMinor);
  const slices = hideAmounts ? withoutSavings(full) : full;

  const {
    over,
    hasDue,
    freeMinor,
    label: headLabel,
  } = monthBalance(
    displayed.surplusMinor,
    billsMinor,
    slices,
    (displayed.goalsMinor ?? 0) + (displayed.comingMinor ?? 0) > 0
  );
  // With no income there is nothing to be left or short of: once something has gone out, the figure is that spending.
  const spentOnly = !slices.hasIncome && displayed.spentMinor > 0;
  const shownFigure = slices.hasIncome || spentOnly;
  const headMinor = spentOnly ? displayed.spentMinor : Math.abs(freeMinor);
  const headNeg = slices.hasIncome && freeMinor < 0;
  // Keep the caption about deductions; the disclosure retains the full income/carryover sum.
  const fromSavings = !hideAmounts && displayed.savingsMinor < 0;
  const refundOnly = !slices.hasIncome && !spentOnly && (displayed.refundOverMinor ?? 0) > 0;
  const headCaption = !slices.hasIncome
    ? refundOnly
      ? 'a refund came in and carries to next month'
      : 'Add income to see what is left'
    : over && !hasDue
      ? 'more went out than came in'
      : displayed.surplusMinor < 0 && !hasDue
        ? 'below zero'
        : fromSavings
          ? `after spending${hasDue ? ' and bills' : ''}, with savings used`
          : `after ${hasDue ? (hideAmounts ? 'deductions and bills' : 'spending, savings and bills') : hideAmounts ? 'deductions' : 'spending and savings'}`;

  // A selected metric explains its figure without replacing the available balance.
  const sliceShown: Record<SliceKey, boolean> = {
    spent: slices.hasIncome && !hideAmounts,
    saved: slices.hasIncome && !hideAmounts && slices.saved > 0,
    due: slices.hasIncome && billsMinor > 0,
  };
  const focus: SliceKey | null =
    picked && picked.period === displayed.periodKey && sliceShown[picked.key] ? picked.key : null;
  const isCurrentMonth = displayed.periodKey === 'month:0';
  const figureLabel = spentOnly
    ? isCurrentMonth || displayed.periodKey === 'year:0'
      ? 'Spent so far'
      : 'Spent'
    : headLabel;
  const focused =
    focus === 'spent'
      ? {
          label: isCurrentMonth ? 'Spent this month' : 'Spent',
          caption: `${sharePct(slices.spent)} of what you had to spend`,
        }
      : focus === 'saved'
        ? {
            label: isCurrentMonth ? 'Saved this month' : 'Saved',
            caption: 'Transfers into savings and investments, minus withdrawals',
          }
        : focus === 'due'
          ? { label: 'Bills still to pay', caption: 'through month end, including arrears' }
          : null;
  const spentBefore = useSpentBefore(displayed.periodKey, displayed.spentMinor, focus === 'spent');
  const pick = (key: SliceKey) => {
    haptics.tap();
    setPicked((prev) =>
      prev && prev.period === displayed.periodKey && prev.key === key
        ? null
        : { period: displayed.periodKey, key }
    );
  };

  const shownToday = displayed.today;
  const weekMode = displayed.spendingTrend?.mode !== 'month';
  const weekTotalMinor =
    displayed.spendingTrend && weekMode
      ? weekBars(displayed.spendingTrend.daily, displayed.spendingTrend.today).reduce(
          (sum, bar) => sum + bar.totalMinor,
          0
        )
      : 0;

  // The current month also gets a day-of-month tick on its line and what can be spent a day from here on.
  const now = new Date();
  const daysLeft = daysLeftInMonth(now);
  const perDayMinor =
    isCurrentMonth && slices.hasIncome && !over ? dailyAllowance(freeMinor, daysLeft) : null;
  const shownTodaySpend = isCurrentMonth && slices.hasIncome ? (displayed.todaySpentMinor ?? null) : null;
  const todayBudgetMinor =
    shownTodaySpend == null ? null : (dailyAllowance(freeMinor + shownTodaySpend, daysLeft + 1) ?? 0);
  const editGoal = useCallback(() => onEditGoal?.(perDayMinor), [onEditGoal, perDayMinor]);
  const legend: LegendItem[] = !slices.hasIncome
    ? []
    : [
        {
          key: 'spent',
          label: 'Spent',
          minor: displayed.spentMinor,
          share: hideAmounts ? undefined : sharePct(slices.spent),
          onPress: hideAmounts ? undefined : () => pick('spent'),
          selected: focus === 'spent',
          hint: 'Shows the spending share',
        },
        ...(!hideAmounts && slices.saved > 0
          ? [
              {
                key: 'saved',
                label: 'Saved',
                minor: displayed.savingsMinor,
                share: sharePct(slices.saved),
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
                minor: billsMinor,
                share: hideAmounts ? undefined : sharePct(slices.due ?? 0),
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
  // Where there is room, the month's figures stand in a column to the left of the ring.
  const beside = balanceInDial && sideDialSize != null && legend.length > 0;
  const legendBelow = !beside && legend.length > 0;
  const hasLinks = dial || !!onSeeInsights || slices.hasIncome;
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
  const pickedDay = selDay && selDay.month === dialMonth ? selDay.day : null;
  const dayIso =
    pickedDay != null && displayed.spendingTrend
      ? `${displayed.spendingTrend.today.slice(0, 8)}${String(pickedDay).padStart(2, '0')}`
      : null;
  const spentOnDay = (iso: string) =>
    (displayed.spendingTrend?.daily ?? []).reduce((sum, d) => (d.date === iso ? sum + d.totalMinor : sum), 0);
  const daySpent = dayIso ? spentOnDay(dayIso) : 0;
  const dayRow = (day: number) => {
    const iso = `${displayed.spendingTrend?.today.slice(0, 8)}${String(day).padStart(2, '0')}`;
    const label = weekdayDayMonth(iso);
    const bill = displayed.billDays?.includes(day);
    const amount = hideAmounts ? undefined : formatMoney(spentOnDay(iso));
    return {
      label,
      amount,
      detail: bill ? 'Bill due' : undefined,
      spoken: [label, amount && `${amount} spent`, bill && 'bill due'].filter(Boolean).join(', '),
    };
  };
  const ringCaption = dayIso
    ? daySpent > 0
      ? 'spent that day · tap to go back'
      : 'nothing spent · tap to go back'
    : perDayMinor != null
      ? // The smaller ring beside the figures is too narrow for both halves on one line.
        `≈ ${formatMoney(perDayMinor)} a day${beside ? '\n' : ' · '}${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left`
      : headCaption;
  // Inside the ring the figure says its own line; outside it, this one follows it.
  const captionLine = (
    <Text style={styles.figureCaption} accessibilityElementsHidden importantForAccessibility="no">
      {headCaption}
    </Text>
  );
  const figure = (
    <HeroFigure
      periodKey={displayed.periodKey}
      label={figureLabel}
      amountMinor={shownFigure ? headMinor : null}
      negative={headNeg}
      caption={headCaption}
      ringCaption={ringCaption}
      day={dayIso ? { name: weekdayDayMonth(dayIso), spentMinor: daySpent } : null}
      withDial={dial}
      ringSize={balanceInDial ? (beside ? sideDialSize : balanceDialSize) : undefined}
      hasSum={slices.hasIncome}
      sumOpen={showWorking}
      onWarm={() => setWarmWorking(true)}
      onToggleSum={toggleWorking}
      onClearDay={() => {
        stopLinger();
        setSelDay(null);
      }}
      canStepForward={canStepForward}
      onStep={onStep}
    />
  );

  // Today's goal line stays under the week view too, so what is under it does not move.
  const hasTodayRow = isCurrentMonth && !!onEditGoal && !!onOpenGarden;
  // With the balance in the ring, the day's figure is already said there, so without a goal the goal row also says what
  // today can still take. Where the ring has no room for it (large text), the allowance keeps its own lines.
  const todayInRow = balanceInDial && shownTodaySpend != null;
  const allowance = (
    <>
      {isCurrentMonth && onEditGoal && onOpenGarden ? (
        <>
          {/* With a goal, the row below speaks for today; without one the month’s allowance stays. */}
          {shownToday == null && !todayInRow && (perDayMinor != null || shownTodaySpend != null) && (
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
            onEditGoal={editGoal}
            onOpenGarden={onOpenGarden}
            free={todayInRow ? { spentMinor: shownTodaySpend, budgetMinor: todayBudgetMinor ?? 0 } : null}
          />
        </>
      ) : perDayMinor != null || shownTodaySpend != null ? (
        <AllowanceTile
          perDayMinor={perDayMinor}
          daysLeft={daysLeft}
          todaySpentMinor={shownTodaySpend}
          todayBudgetMinor={todayBudgetMinor}
        />
      ) : null}
    </>
  );
  return (
    <View>
      <View
        style={[
          styles.light,
          beside && !showingWeek && styles.lightBeside,
          {
            height:
              dial && !showingWeek
                ? stacked
                  ? MONTH_DIAL_SIZE
                  : beside
                    ? sideDialSize
                    : balanceDialSize
                : 130,
          },
        ]}
      >
        <SoftLight size={dial && !showingWeek ? 460 : 380} />
      </View>
      <View style={styles.card}>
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
                      style={[styles.dialTop, stacked && styles.dialTopStacked, beside && styles.dialBeside]}
                    >
                      {beside && <HeroLegend items={legend} column />}
                      {!balanceInDial && figure}
                      {!balanceInDial && captionLine}
                      <MonthDial
                        daily={displayed.spendingTrend.daily}
                        today={displayed.spendingTrend.today}
                        billDays={displayed.billDays}
                        currentMonth={isCurrentMonth}
                        progressLabel={monthProgress}
                        balance={balanceInDial ? figure : undefined}
                        balanceDialSize={beside ? sideDialSize : undefined}
                        selectedDay={pickedDay}
                        onScrubStart={(day) => {
                          stopLinger();
                          haptics.tap();
                          setSelDay({ month: dialMonth, day });
                          onDialHold?.(true);
                        }}
                        onScrub={(day) => {
                          haptics.tap();
                          setSelDay({ month: dialMonth, day });
                        }}
                        onScrubEnd={() => {
                          onDialHold?.(false);
                          stopLinger();
                          linger.current = setTimeout(() => setSelDay(null), DURATIONS.holdLinger);
                        }}
                        onSelectDay={(day) => {
                          stopLinger();
                          haptics.tap();
                          setSelDay((prev) =>
                            prev && prev.month === dialMonth && prev.day === day
                              ? null
                              : { month: dialMonth, day }
                          );
                        }}
                      />
                    </View>
                  </>
                ) : (
                  <View style={[styles.figureTop, stacked && styles.figureTopStacked]}>
                    {figure}
                    {captionLine}
                  </View>
                )}
              </View>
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
                <View style={styles.weekFigure} accessible>
                  <Text style={styles.balanceLabel}>{weekMode ? 'Spent in 7 days' : 'Spent'}</Text>
                  <Text
                    style={styles.headValue}
                    numberOfLines={stacked ? undefined : 1}
                    adjustsFontSizeToFit={!stacked}
                    minimumFontScale={0.5}
                  >
                    {formatMoney(weekMode ? weekTotalMinor : displayed.spentMinor)}
                  </Text>
                </View>
                <View style={styles.weekTile}>
                  <Bars
                    daily={displayed.spendingTrend.daily}
                    today={displayed.spendingTrend.today}
                    periodMode={displayed.spendingTrend.mode}
                    goalMinor={shownToday?.goalMinor ?? null}
                    todaySpentMinor={shownToday?.spentMinor ?? null}
                  />
                  <View style={styles.panelRule} />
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
              </ReanimatedAnimated.View>
            </View>
          )}
          {/* Fades in whichever view a switch brings in, as a sheet of the page’s colour lifting off it. */}
          <SolidFade
            key={showingWeek ? 'week' : 'overview'}
            play={switched}
            coverColor={theme.colors.home.background}
            pointerEvents="none"
            style={StyleSheet.absoluteFill}
          />
        </View>
        {!showingWeek && (legend.length > 0 || hasLinks) && (
          <View style={styles.panel}>
            {/* The tile stays where it is; only the month’s own figures turn with the ring. */}
            <ReanimatedAnimated.View
              style={[legendBelow && styles.panelFigures, figuresSlideStyle]}
              {...panHandlers}
            >
              {legendBelow && <HeroLegend items={legend} />}
              {/* Keyed by period: a new month arrives without the old month’s line closing in it. */}
              <FocusCaption
                key={displayed.periodKey}
                text={focused && `${focused.label} · ${focused.caption}`}
                before={spentBefore}
              />
            </ReanimatedAnimated.View>
            {legendBelow && hasLinks && <View style={styles.panelRule} />}
            <HeroLinks
              spendingLabel={displayed.spendingTrend ? (weekMode ? 'Last 7 days' : 'By week') : null}
              onSpending={toggleSpending}
              pickedDay={
                dayIso && pickedDay != null ? { day: pickedDay, name: weekdayDayMonth(dayIso) } : null
              }
              pickerOpen={dayPickerOpen}
              onChooseDay={dial ? () => setDayPickerOpen(true) : undefined}
              onInsights={onSeeInsights ? () => onSeeInsights(displayed.periodKey) : undefined}
              sum={
                slices.hasIncome
                  ? { open: showWorking, onWarm: () => setWarmWorking(true), onToggle: toggleWorking }
                  : null
              }
            />
            {slices.hasIncome && (
              <HeroSum
                content={displayed}
                freeMinor={freeMinor}
                dueMinor={hasDue ? billsMinor : 0}
                hideAmounts={hideAmounts}
                open={showWorking}
                warm={warmWorking}
              />
            )}
          </View>
        )}
      </View>
      <EntryButtons />
      {(!showingWeek || hasTodayRow) && <View style={styles.card}>{allowance}</View>}
      {dayPickerOpen && dial && (
        <ActionSheet
          visible
          title="Choose day"
          onClose={() => setDayPickerOpen(false)}
          items={[
            ...(pickedDay == null
              ? []
              : [
                  {
                    key: 'month',
                    label: 'Month overview',
                    onPress: () => {
                      stopLinger();
                      setSelDay(null);
                    },
                  },
                ]),
            ...Array.from({ length: dayOf }, (_, index) => {
              const day = dayOf - index;
              return {
                key: String(day),
                ...dayRow(day),
                picked: pickedDay === day,
                onPress: () => {
                  stopLinger();
                  setSelDay({ month: dialMonth, day });
                },
              };
            }),
          ]}
        />
      )}
    </View>
  );
}
