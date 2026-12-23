import { useCallback, useRef, useState } from 'react';
import { View, Pressable, StyleSheet, useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Text } from '@/components/Text';
import Feather from '@expo/vector-icons/Feather';
import { homeInk as summaryInk } from './homeInk';
import { homeTones } from './homeTones';
import { MonthDial, MONTH_DIAL_SIZE } from './MonthDial';
import { daysInMonthOf, ringOf } from './dialTicks';
import { ExpenseDot, type Flight } from './ExpenseDot';
import { openingPart, Rise, useOpening } from './homeOpening';
import { RunningAmount } from './RunningAmount';
import { useContentWidth } from '@/components/ColumnFrame';
import { SolidFade } from '@/components/SolidFade';
import { ActionSheet } from '@/components/ActionSheet';
import ReanimatedAnimated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { theme } from '@/constants/theme';
import { formatMoney, formatMaskableMoney } from '@/lib/money';
import { haptics } from '@/lib/haptics';
import { ROW_LAYOUT, ROW_EXIT, PANEL_ENTER, timing } from '@/lib/animation';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { usePrivacy } from '@/theme/PrivacyContext';
import { useStacked } from '@/hooks/useStacked';
import { heroSlices, withoutSavings, heroPct, monthBalance } from './heroSlices';
import { daysLeftInMonth, dailyAllowance } from './allowance';
import { HeroLegend, type LegendItem } from './HeroLegend';
import { TodayRow } from './TodayRow';

import { AllowanceTile } from './AllowanceTile';
import { weekdayDayMonth } from '@/lib/dateLabels';
import { PANEL, panelLayout, styles } from './hero.styles';
import { useHeroTurn, type HeroContent } from './useHeroTurn';
import { WorkingRow } from './WorkingRow';
import { SpendBars } from './SpendBars';
import { HeroActions, addButtonCentre } from './HeroActions';
import { weekBars, monthBars } from './spendBarData';
import { withPressed } from '@/lib/pressed';
import { getScheme } from '@/theme/scheme';

type SliceKey = 'spent' | 'saved' | 'due';

/** Scrolled further than this, the ring is out of view and an added expense does not fly to it. */
const RING_IN_VIEW = 120;
const FLASH_MS = 900;
/** The largest text the figures still have room for beside the ring. */
const BESIDE_MAX_TEXT = 1.15;

/**
 * Home's month: one panel with the ring of the month's days, what is left in its middle and the figures beside it, then
 * today against the daily goal, the entry buttons and the links. Swipe the panel sideways to step the period. As Home
 * scrolls the panel stays a little behind and the rest slides over it. `displayed` lags `periodKey` so the old figures slide out first; a `runId` guard stops
 * a stale slide overwriting a newer one.
 */
export function ThisMonthHero({
  periodKey,
  direction,
  period,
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
  scrollY,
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
  /** Home's scroll offset: the panel stays behind as it grows. Left out, nothing moves with the scroll. */
  scrollY?: SharedValue<number>;
  dueMinor?: number | null;
  carryMinor?: number;
  periodKey: string;
  direction: -1 | 0 | 1;
  /** The period control (the month pill), top right. */
  period?: React.ReactNode;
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
  const reduce = useReduceMotion();
  const { fontScale } = useWindowDimensions();
  const contentWidth = useContentWidth();
  const layout = panelLayout(contentWidth);
  const { displayed, slideStyle, nameStyle, rhythmSlideStyle, words, panHandlers } = useHeroTurn({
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
  // The day picked on the dial: the figure in the middle speaks for it until it is tapped again.
  const [dayPickerOpen, setDayPickerOpen] = useState(false);
  const [selDay, setSelDay] = useState<{ period: string; day: number } | null>(null);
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
  const headMinor = Math.abs(freeMinor);
  const headNeg = freeMinor < 0;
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
          key: 'spent' as const,
          label: 'Spent',
          minor: displayed.spentMinor,
          share: hideAmounts ? undefined : heroPct(slices.spent),
          fraction: hideAmounts ? undefined : slices.spent,
          onPress: hideAmounts ? undefined : () => pick('spent'),
          selected: focus === 'spent',
          hint: 'Shows the spending share',
        },
        ...(!hideAmounts && slices.saved > 0
          ? [
              {
                key: 'saved' as const,
                label: 'Saved',
                minor: displayed.savingsMinor,
                share: heroPct(slices.saved),
                fraction: slices.saved,
                onPress: () => pick('saved'),
                selected: focus === 'saved',
                hint: 'Explains what was saved in this period',
              },
            ]
          : []),
        ...(displayed.dueMinor != null && billsMinor > 0
          ? [
              {
                key: 'due' as const,
                label: 'Bills left',
                minor: billsMinor,
                share: hideAmounts ? undefined : heroPct(slices.due ?? 0),
                fraction: hideAmounts ? undefined : (slices.due ?? 0),
                onPress: () => {
                  // Bills left also opens the sum behind the figure; picking it again closes both.
                  pick('due');
                  setShowWorking((visible) => !visible);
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
  const monthProgress = isCurrentMonth ? `Day ${dayOf} of ${monthDays}` : 'Whole month';
  // Beside the month's name, or the year's: shorter where the line has little room.
  const progressLine = dial
    ? isCurrentMonth && stacked
      ? `Day ${dayOf}`
      : monthProgress
    : displayed.periodKey === 'year:0'
      ? 'So far'
      : displayed.periodKey.startsWith('year')
        ? 'Whole year'
        : monthProgress;
  const pickedDay = selDay && selDay.period === displayed.periodKey ? selDay.day : null;
  const dayIso =
    pickedDay != null && displayed.spendingTrend
      ? `${displayed.spendingTrend.today.slice(0, 8)}${String(pickedDay).padStart(2, '0')}`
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
  const centreLabel = dayIso ? dayName(dayIso) : headLabel;
  const centreAmount = dayIso ? formatMoney(daySpent) : formatMoney(headMinor);
  const centreCaption = dayIso
    ? daySpent > 0
      ? 'spent that day · tap to go back'
      : 'nothing spent · tap to go back'
    : perDayMinor != null
      ? `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left`
      : headCaption;
  const beside = dial && !stacked && fontScale <= BESIDE_MAX_TEXT && legend.length > 0;
  const dialSize = balanceInDial ? layout.ring : MONTH_DIAL_SIZE;
  // The figure shrinks a step as it grows, so a long amount stays inside the ring.
  const centreFont = centreSize(centreAmount.length, dialSize);
  const figure = (
    <Pressable
      disabled={!slices.hasIncome && !dayIso}
      onPress={dayIso ? () => setSelDay(null) : toggleWorking}
      style={withPressed([styles.figureValue, balanceInDial && styles.dialBalance])}
      accessible
      accessibilityRole={slices.hasIncome || dayIso ? 'button' : undefined}
      accessibilityState={slices.hasIncome && !dayIso ? { expanded: showWorking } : undefined}
      accessibilityLabel={
        dayIso
          ? `${centreLabel}, ${centreAmount} spent. Tap to go back`
          : slices.hasIncome
            ? `${headLabel}, ${formatMoney(headMinor)}, ${headCaption}`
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
      <Words show={words}>
        <Text style={[styles.balanceLabel, balanceInDial && styles.dialLabel]}>{centreLabel}</Text>
      </Words>
      {dayIso ? (
        <Text style={[styles.headValue, balanceInDial && centreFont]} numberOfLines={1} adjustsFontSizeToFit>
          {centreAmount}
        </Text>
      ) : slices.hasIncome ? (
        <RunningAmount
          minor={headMinor}
          style={[styles.headValue, balanceInDial && centreFont, headNeg && styles.headValueNeg]}
          numberOfLines={stacked ? undefined : 1}
          adjustsFontSizeToFit={!stacked}
          minimumFontScale={0.75}
        />
      ) : (
        <Text style={styles.headValue}>—</Text>
      )}
      <Words show={words}>
        {!dayIso && perDayMinor != null && (
          <Text style={styles.dialPerDay}>≈ {formatMoney(perDayMinor)} a day</Text>
        )}
        <Text style={balanceInDial ? styles.dialCaption : styles.headCaption}>{centreCaption}</Text>
      </Words>
    </Pressable>
  );

  const allowanceTile = (perDayMinor != null || shownTodaySpend != null) && (
    <View style={[styles.card, styles.allowance]}>
      <AllowanceTile
        perDayMinor={perDayMinor}
        daysLeft={daysLeft}
        todaySpentMinor={shownTodaySpend}
        todayBudgetMinor={todayBudgetMinor}
      />
    </View>
  );
  // Today's place under the panel: the daily goal and the garden, in the current month alone. Without a goal the
  // month's own allowance stays above the invitation to set one.
  const todayRow = isCurrentMonth && onEditGoal && onOpenGarden && (
    <TodayRow
      goalMinor={shownToday?.goalMinor ?? null}
      spentMinor={shownToday?.spentMinor ?? 0}
      streakDays={displayed.streakDays ?? null}
      onEditGoal={() => onEditGoal(perDayMinor)}
      onOpenGarden={onOpenGarden}
    />
  );
  const showAllowance = !!allowanceTile && (!todayRow || shownToday == null);

  const links: {
    key: string;
    icon: 'bar-chart-2' | 'calendar' | 'pie-chart';
    text: string;
    props: object;
  }[] = [
    ...(displayed.spendingTrend
      ? [
          {
            key: 'week',
            icon: 'bar-chart-2' as const,
            text: weekMode ? 'Last 7 days' : 'By week',
            props: { accessibilityLabel: weekMode ? 'Last 7 days' : 'By week', onPress: toggleSpending },
          },
          {
            key: 'day',
            icon: 'calendar' as const,
            text: dayIso ? `Day ${pickedDay}` : 'Choose day',
            props: {
              accessibilityLabel: dayIso ? 'Change day, ' + centreLabel : 'Choose day',
              accessibilityState: { expanded: dayPickerOpen },
              onPress: () => setDayPickerOpen(true),
            },
          },
        ]
      : []),
    ...(onSeeInsights
      ? [
          {
            key: 'insights',
            icon: 'pie-chart' as const,
            text: 'Insights',
            props: {
              accessibilityLabel: 'See spending insights',
              onPress: () => onSeeInsights(displayed.periodKey),
            },
          },
        ]
      : []),
  ];
  const linkRow = links.length > 0 && (
    <View style={[styles.card, styles.linkRow, stacked && styles.linkRowWrap]}>
      {links.map((link, i) => (
        <View key={link.key} style={styles.linkSlot}>
          {i > 0 && !stacked && <View style={styles.linkDivider} />}
          <Pressable
            accessibilityRole="button"
            {...link.props}
            style={withPressed([
              styles.linkChip,
              stacked && styles.linkChipWrap,
              link.key === 'day' && dayIso != null && styles.activeDay,
            ])}
          >
            <Feather name={link.icon} size={15} color={summaryInk.link} />
            <Text style={styles.linkChipText}>{link.text}</Text>
          </Pressable>
        </View>
      ))}
    </View>
  );

  // The panel stays a little behind as Home scrolls, shrinks a touch and fades, and the rest slides over it. It never
  // falls further back than the rest can cover.
  const clock = useOpening();
  const restHeight = useSharedValue(160);
  const ringMiddle = PANEL.top + PANEL.bar + PANEL.barGap + dialSize / 2;
  const depth = useAnimatedStyle(() => {
    const y = scrollY && !reduce ? Math.max(0, scrollY.value) : 0;
    const p = Math.min(1, y / 300);
    const faded = Math.min(1, Math.max(0, (p - 0.3) / 0.7));
    return {
      opacity: openingPart(clock.value, 0, 380) * (1 - 0.7 * faded),
      transform: [
        { translateY: Math.min(y * 0.42, Math.max(0, restHeight.value - 24)) },
        { scale: 1 - 0.085 * p },
      ],
    };
  });
  const edge = useAnimatedStyle(() => ({
    opacity: scrollY && !reduce ? Math.min(1, Math.max(0, scrollY.value) / 75) : 0,
  }));

  // An expense just saved goes from the button to today's mark, which answers, and the Spent row lights up.
  const [added, setAdded] = useState(0);
  const flash = useSharedValue(0);
  const places = useRef({ rest: 0, buttons: 0 });
  const route = (): Flight | null => {
    if (!dial || showingWeek || !balanceInDial || (scrollY?.get() ?? 0) > RING_IN_VIEW) return null;
    const { radius } = ringOf(dialSize);
    const angle = -Math.PI / 2 + ((dayOf - 1) / monthDays) * 2 * Math.PI;
    const middle = beside ? PANEL.side + PANEL.pad + dialSize / 2 : contentWidth / 2;
    const button = addButtonCentre(contentWidth, stacked);
    return {
      from: { x: button.x, y: places.current.rest + places.current.buttons + button.y },
      to: { x: middle + Math.cos(angle) * (radius - 6), y: ringMiddle + Math.sin(angle) * (radius - 6) },
    };
  };
  const landed = useCallback(() => {
    setAdded((n) => n + 1);
    flash.set(1);
    flash.set(withTiming(0, timing(FLASH_MS)));
  }, [flash]);

  return (
    <View>
      <ReanimatedAnimated.View layout={ROW_LAYOUT}>
        <ReanimatedAnimated.View
          needsOffscreenAlphaCompositing
          style={[styles.panel, { transformOrigin: ['50%', ringMiddle, 0] }, depth]}
        >
          <LinearGradient
            colors={homeTones.panel}
            locations={[0, 0.55, 1]}
            start={{ x: 0, y: 0 }}
            end={{ x: 0.35, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.bar}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Previous period"
              onPress={() => onStep(-1)}
              style={withPressed(styles.step)}
            >
              <View style={[styles.stepDisc, { backgroundColor: homeTones.arrow }]}>
                <Feather name="chevron-left" size={20} color={summaryInk.secondary} />
              </View>
            </Pressable>
            <ReanimatedAnimated.View style={[styles.barName, nameStyle]}>
              {renderPeriod ? renderPeriod(displayed.periodKey, progressLine) : period}
            </ReanimatedAnimated.View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Next period"
              accessibilityState={{ disabled: !canStepForward }}
              disabled={!canStepForward}
              onPress={() => onStep(1)}
              style={withPressed([styles.step, !canStepForward && styles.stepOff])}
            >
              <View style={[styles.stepDisc, { backgroundColor: homeTones.arrow }]}>
                <Feather name="chevron-right" size={20} color={summaryInk.secondary} />
              </View>
            </Pressable>
          </View>

          <View>
            <View
              style={showingWeek && styles.hidden}
              accessibilityElementsHidden={showingWeek}
              importantForAccessibility={showingWeek ? 'no-hide-descendants' : 'auto'}
            >
              <ReanimatedAnimated.View style={[styles.body, slideStyle]} {...panHandlers}>
                {dial && displayed.spendingTrend ? (
                  <View style={[styles.dialTop, beside && styles.dialInline]}>
                    {!balanceInDial && figure}
                    <MonthDial
                      daily={displayed.spendingTrend.daily}
                      today={displayed.spendingTrend.today}
                      billDays={displayed.billDays}
                      currentMonth={isCurrentMonth}
                      progressLabel={monthProgress}
                      balance={balanceInDial ? figure : undefined}
                      size={dialSize}
                      selectedDay={pickedDay}
                      onSelectDay={(day) => {
                        haptics.tap();
                        setSelDay((prev) =>
                          prev && prev.period === displayed.periodKey && prev.day === day
                            ? null
                            : { period: displayed.periodKey, day }
                        );
                      }}
                      onSlideToDay={(day) => {
                        haptics.tap();
                        setSelDay({ period: displayed.periodKey, day });
                      }}
                      dayLabel={dayLabel}
                      added={added}
                    />
                    {beside && (
                      <HeroLegend items={legend} layout="beside" width={layout.figures} flash={flash} />
                    )}
                  </View>
                ) : (
                  figure
                )}
                {!beside && legend.length > 0 && (
                  <HeroLegend items={legend} layout={stacked ? 'lines' : 'row'} flash={flash} />
                )}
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
              coverColor={homeTones.panel[1]}
              pointerEvents="none"
              style={StyleSheet.absoluteFill}
            />
          </View>
          {!showingWeek && !slices.hasIncome && <View style={styles.noBreakdown} />}
          {!showingWeek && slices.hasIncome && (
            <>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="How it adds up"
                accessibilityState={{ expanded: showWorking }}
                onPress={toggleWorking}
                style={withPressed(styles.breakdown)}
              >
                <Text style={styles.linkChipText}>{showWorking ? 'Hide breakdown' : 'How it adds up'}</Text>
                <Feather
                  name={showWorking ? 'chevron-up' : 'chevron-down'}
                  color={summaryInk.link}
                  size={16}
                />
              </Pressable>
              {showWorking && (
                <ReanimatedAnimated.View entering={PANEL_ENTER} exiting={ROW_EXIT} style={styles.working}>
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
                  <WorkingRow label="Left to spend" value={formatMoney(displayed.surplusMinor)} total />
                  {hasDue && (
                    <>
                      <WorkingRow label="Still to pay" value={`−${formatMoney(billsMinor)}`} due />
                      <WorkingRow label="Left after bills" value={formatMoney(freeMinor)} total />
                    </>
                  )}
                  {shownPace && (
                    <WorkingRow
                      label={`Likely spent by ${shownPace.byLabel}`}
                      value={`about ${formatMoney(Math.round(shownPace.projectedMinor / 10000) * 10000)}`}
                    />
                  )}
                </ReanimatedAnimated.View>
              )}
            </>
          )}
        </ReanimatedAnimated.View>
      </ReanimatedAnimated.View>
      <ReanimatedAnimated.View
        layout={ROW_LAYOUT}
        style={styles.rest}
        onLayout={(event: LayoutChangeEvent) => {
          places.current.rest = event.nativeEvent.layout.y;
          restHeight.set(event.nativeEvent.layout.height);
        }}
      >
        <ReanimatedAnimated.View pointerEvents="none" style={[styles.restEdge, edge]}>
          <LinearGradient colors={shadeEdge()} style={StyleSheet.absoluteFill} />
        </ReanimatedAnimated.View>
        <View style={[styles.restFace, StyleSheet.absoluteFill]} />
        {!showingWeek && (showAllowance || todayRow) && (
          <Rise order={0} style={styles.restGroup}>
            {showAllowance && allowanceTile}
            {todayRow}
          </Rise>
        )}
        <View
          onLayout={(event) => {
            places.current.buttons = event.nativeEvent.layout.y;
          }}
        >
          <Rise order={1}>
            <HeroActions />
          </Rise>
        </View>
        {!showingWeek && linkRow && <Rise order={2}>{linkRow}</Rise>}
      </ReanimatedAnimated.View>
      {displayed.savedExpenseIds && (
        <ExpenseDot ids={displayed.savedExpenseIds} route={route} onLand={landed} />
      )}
      {dayPickerOpen && dial && (
        <ActionSheet
          visible
          title="Choose day"
          onClose={() => setDayPickerOpen(false)}
          items={[
            ...(pickedDay == null
              ? []
              : [{ key: 'month', label: 'Month overview', onPress: () => setSelDay(null) }]),
            ...Array.from({ length: dayOf }, (_, index) => {
              const day = dayOf - index;
              return {
                key: String(day),
                label: dayLabel(day),
                icon: pickedDay === day ? ('check' as const) : undefined,
                onPress: () => setSelDay({ period: displayed.periodKey, day }),
              };
            }),
          ]}
        />
      )}
    </View>
  );
}

/** The figure in the middle of the ring: a step smaller for each digit a long amount adds, and in a smaller ring. */
function centreSize(length: number, ring: number) {
  const steps = [28, 24, 22, 19, 17];
  const fontSize = steps[Math.min(3, Math.max(0, length - 7)) + (ring < 180 ? 1 : 0)];
  return { fontSize, lineHeight: Math.round(fontSize * 1.2) };
}

/** Words that change with the period: they fade out before the month turns and in after it. */
function Words({ show, children }: { show: SharedValue<number>; children: React.ReactNode }) {
  const style = useAnimatedStyle(() => ({ opacity: show.value }));
  return <ReanimatedAnimated.View style={style}>{children}</ReanimatedAnimated.View>;
}

/** The soft shadow the lower part casts on the month as it slides over it. */
function shadeEdge(): [string, string] {
  return getScheme() === 'dark'
    ? ['rgba(0,0,0,0)', 'rgba(0,0,0,0.6)']
    : ['rgba(34,58,110,0)', 'rgba(34,58,110,0.2)'];
}
