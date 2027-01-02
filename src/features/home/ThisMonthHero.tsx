import { memo, useCallback, useState } from 'react';
import { View, Pressable } from 'react-native';
import { Text } from '@/components/Text';
import Feather from '@expo/vector-icons/Feather';
import { homeInk as summaryInk } from '@/theme/ink';
import { MonthBar } from './MonthBar';
import { daysInMonthOf } from './dialDays';
import { SoftLight } from '@/components/SoftLight';
import { ActionSheet } from '@/components/ActionSheet';
import ReanimatedAnimated from 'react-native-reanimated';
import { formatMoney } from '@/lib/money';
import { haptics } from '@/lib/haptics';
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
import { HeroSum } from './HeroSum';
import { HeroActions } from './HeroActions';
import { withPressed } from '@/lib/pressed';

// It does not change when a figure is picked or the sum is opened, so it is not drawn again for it.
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
 * The top of Home, straight on the page: what is left, large and left-aligned, with what it allows a day; one bar split
 * into what the month's money went to, the figures under it, the line a picked figure opens, the sum behind it, then the
 * entry shortcuts and today's goal. Swipe it sideways to step the period. `displayed` lags `periodKey` so the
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
  savedExpenseIds,
  billDays,
  streakDays = null,
  onEditGoal,
  onOpenGarden,
}: Omit<HeroContent, 'dueMinor' | 'carryMinor'> & {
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
  const { displayed, slideStyle, figuresSlideStyle, panHandlers } = useHeroTurn({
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
  // The day picked from the list of the month's days: the figure speaks for it until it is tapped.
  const [dayPickerOpen, setDayPickerOpen] = useState(false);
  // It keeps the month it was picked in: past midnight on the 1st, "this month" is another one.
  const [selDay, setSelDay] = useState<{ month: string; day: number } | null>(null);
  const toggleWorking = () => {
    haptics.tap();
    setShowWorking((v) => !v);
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
          color: summaryInk.shareSpent,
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
                color: summaryInk.shareSaved,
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
                color: summaryInk.shareDue,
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

  // A month has its days: a screen reader can pick one from the figure.
  const dial = displayed.spendingTrend != null;
  // The bar's parts: what was spent, saved and is still owed in bills, and the rest of the month's money as free, so
  // the bar always fills (money set aside for goals counts as free there). With amounts hidden there is no bar, as its
  // parts are shares of income.
  const shares =
    slices.hasIncome && !hideAmounts
      ? {
          spent: slices.spent,
          saved: slices.saved,
          due: slices.due ?? 0,
          free: Math.max(0, 1 - slices.spent - slices.saved - (slices.due ?? 0)),
        }
      : null;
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
  // The line under the figure: the picked day's, or what the month allows a day from here on.
  const line = dayIso ? (
    daySpent > 0 ? (
      'spent that day · tap to go back'
    ) : (
      'nothing spent · tap to go back'
    )
  ) : perDayMinor != null ? (
    <>
      <Text style={styles.figureLineStrong}>{`${formatMoney(perDayMinor)} a day`}</Text>
      {daysLeft === 1 ? ' for the last day' : ` for the next ${daysLeft} days`}
    </>
  ) : (
    headCaption
  );
  const barLabel = shares
    ? `Of this month’s money, ${sharePct(shares.spent)} spent, ${sharePct(shares.saved)} saved, ${sharePct(shares.due)} for bills and ${sharePct(shares.free)} free`
    : '';
  const figure = (
    <HeroFigure
      periodKey={displayed.periodKey}
      label={figureLabel}
      amountMinor={shownFigure ? headMinor : null}
      negative={headNeg}
      caption={headCaption}
      line={line}
      day={dayIso ? { name: weekdayDayMonth(dayIso), spentMinor: daySpent } : null}
      hasSum={slices.hasIncome}
      sumOpen={showWorking}
      onWarm={() => setWarmWorking(true)}
      onToggleSum={toggleWorking}
      onClearDay={() => {
        setSelDay(null);
      }}
      canStepForward={canStepForward}
      onStep={onStep}
      onChooseDay={dial ? () => setDayPickerOpen(true) : undefined}
    />
  );

  // What the month allows a day is already said under the figure, so without a goal the goal row also says what today can
  // still take. At large text, the allowance keeps its own lines.
  const todayInRow = dial && !stacked && shownTodaySpend != null;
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
      <View style={styles.light}>
        <SoftLight size={380} height={300} />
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
          <View>
            <ReanimatedAnimated.View style={[styles.body, slideStyle]} {...panHandlers}>
              <View style={styles.figure}>
                {displayed.savedExpenseIds && (
                  <JustAddedGlow ids={displayed.savedExpenseIds} surface="homeBalance" />
                )}
                {figure}
              </View>
            </ReanimatedAnimated.View>
          </View>
        </View>
        {/* The month’s bar and its figures, on the page. Only they turn with the period; the links stay. */}
        {(shares || legend.length > 0) && (
          <ReanimatedAnimated.View style={[styles.parts, figuresSlideStyle]} {...panHandlers}>
            {shares && <MonthBar shares={shares} focus={focus} label={barLabel} />}
            {legend.length > 0 && <HeroLegend items={legend} />}
          </ReanimatedAnimated.View>
        )}
        {/* What a picked figure means, under the figures. Keyed by period: a new month arrives without the old month’s
            line closing in it. */}
        <ReanimatedAnimated.View style={[styles.focusLine, figuresSlideStyle]} {...panHandlers}>
          <FocusCaption
            key={displayed.periodKey}
            text={focused && `${focused.label} · ${focused.caption}`}
            before={spentBefore}
          />
        </ReanimatedAnimated.View>
        {slices.hasIncome && (
          <>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="How it adds up"
              accessibilityState={{ expanded: showWorking }}
              onPressIn={() => setWarmWorking(true)}
              onPress={toggleWorking}
              style={withPressed(styles.sumLink)}
            >
              <Text style={styles.sumLinkText}>{showWorking ? 'Hide breakdown' : 'How it adds up'}</Text>
              <Feather name={showWorking ? 'chevron-up' : 'chevron-down'} size={15} color={summaryInk.link} />
            </Pressable>
            <View style={styles.sumTile}>
              <HeroSum
                content={displayed}
                freeMinor={freeMinor}
                dueMinor={hasDue ? billsMinor : 0}
                hideAmounts={hideAmounts}
                open={showWorking}
                warm={warmWorking}
              />
            </View>
          </>
        )}
      </View>
      <EntryButtons />
      <View style={styles.card}>{allowance}</View>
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
