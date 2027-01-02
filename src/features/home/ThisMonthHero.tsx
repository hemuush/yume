import { memo, useState } from 'react';
import { View, Pressable, type LayoutChangeEvent } from 'react-native';
import { Text } from '@/components/Text';
import Feather from '@expo/vector-icons/Feather';
import { homeInk as summaryInk } from '@/theme/ink';
import { ActionSheet } from '@/components/ActionSheet';
import { ModalSheet } from '@/components/ModalSheet';
import ReanimatedAnimated from 'react-native-reanimated';
import { formatMoney } from '@/lib/money';
import { haptics } from '@/lib/haptics';
import { JustAddedGlow } from '@/components/JustAddedGlow';
import { usePrivacy } from '@/theme/PrivacyContext';
import { useStacked } from '@/hooks/useStacked';
import { sharePct } from '@/lib/format';
import { daysLeftInMonth, dailyAllowance } from './allowance';
import { heroHeadline } from './heroMoney';
import { HeroLegend, type LegendItem } from './HeroLegend';
import { weekdayDayMonth } from '@/lib/dateLabels';
import { periodLabel } from '@/lib/period';
import { styles } from './hero.styles';
import { useHeroTurn, type HeroContent } from './useHeroTurn';
import { HeroFigure } from './HeroFigure';
import { HeroSum } from './HeroSum';
import { HeroActions } from './HeroActions';
import { withPressed } from '@/lib/pressed';

/** The sum's pill is 36 tall: the rest of a full touch target lies around it. */
const SUM_SLOP = { top: 6, bottom: 6, left: 4, right: 4 };
// It does not change when the sum is opened, so it is not drawn again for it.
const EntryButtons = memo(HeroActions);

/** The period a card's key names ("month:-1"), as its label says it. */
const periodName = (key: string) => {
  const [kind, offset] = key.split(':');
  return periodLabel({ granularity: kind === 'year' ? 'year' : 'month', offset: Number(offset) });
};

/**
 * The top of Home, over its sky in two columns: what is left, large, at the left, with what it allows a day and the
 * link to the sum behind it (a sheet); spent, saved and bills left ruled off at the right. Then the entry shortcuts.
 * Swipe it sideways to step the period. `displayed` lags `periodKey` so the old figures slide out first (see
 * useHeroTurn).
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
  olderMinor = 0,
  goalsMinor = 0,
  comingMinor = 0,
  laterInMinor = 0,
  refundOverMinor = 0,
  dueMinor = null,
  pace = null,
  spendingTrend = null,
  savedExpenseIds,
  billDays,
  fadeStyle,
  onFigureBottom,
}: Omit<HeroContent, 'dueMinor' | 'carryMinor'> & {
  /** Fades the figures as the page scrolls them under the header. */
  fadeStyle?: React.ComponentProps<typeof ReanimatedAnimated.View>['style'];
  /** Where the large figure ends, from the top of the card: past it, the header keeps the figure. */
  onFigureBottom?: (bottom: number) => void;
  savedExpenseIds?: string[];
  /** Day numbers of this month with a bill due, marked in the list of days. */
  billDays?: number[];
  dueMinor?: number | null;
  carryMinor?: number;
  periodKey: string;
  direction: -1 | 0 | 1;
  onPeriodDisplayed?: (key: string) => void;
  canStepForward: boolean;
  /** -1 for the period before, 1 for the one after. */
  onStep: (dir: -1 | 1) => void;
  /** Where this month's spending is heading (monthPace) — the current month only, from the 5th. */
  pace?: { projectedMinor: number; byLabel: string } | null;
}) {
  const { hideAmounts } = usePrivacy();
  const stacked = useStacked();
  const { displayed, slideStyle, panHandlers } = useHeroTurn({
    periodKey,
    billDays,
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
    pace,
    spendingTrend,
    onPeriodDisplayed,
    canStepForward,
    onStep,
  });
  // The sum behind "Left after bills", opened in a sheet.
  const [showWorking, setShowWorking] = useState(false);
  // The day picked from the list of the month's days: the figure speaks for it until it is tapped.
  const [dayPickerOpen, setDayPickerOpen] = useState(false);
  // It keeps the month it was picked in: past midnight on the 1st, "this month" is another one.
  const [selDay, setSelDay] = useState<{ month: string; day: number } | null>(null);
  const openWorking = () => {
    haptics.tap();
    setShowWorking(true);
  };
  const isCurrentMonth = displayed.periodKey === 'month:0';
  // With no income there is nothing to be left or short of: once something has gone out, the figure is that spending.
  const {
    billsMinor,
    slices,
    over,
    hasDue,
    freeMinor,
    spentOnly,
    minor: headMinor,
    negative: headNeg,
    figureLabel,
  } = heroHeadline(displayed, hideAmounts, isCurrentMonth || displayed.periodKey === 'year:0');
  // Keep the caption about deductions; the sum retains the full income/carryover.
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

  // The current month also says what can be spent a day from here on.
  const now = new Date();
  const daysLeft = daysLeftInMonth(now);
  const perDayMinor =
    isCurrentMonth && slices.hasIncome && !over ? dailyAllowance(freeMinor, daysLeft) : null;
  const sumLine = { onPress: openWorking, expanded: showWorking, hint: 'Shows how this adds up' };
  const legend: LegendItem[] = !slices.hasIncome
    ? []
    : [
        {
          key: 'spent',
          label: 'Spent',
          minor: displayed.spentMinor,
          share: hideAmounts ? undefined : sharePct(slices.spent),
          ...sumLine,
        },
        ...(!hideAmounts && slices.saved > 0
          ? [
              {
                key: 'saved',
                label: 'Saved',
                minor: displayed.savingsMinor,
                share: sharePct(slices.saved),
                ...sumLine,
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
                ...sumLine,
              },
            ]
          : []),
      ];

  // A month has its days: a screen reader can pick one from the figure.
  const dial = displayed.spendingTrend != null;
  const dayOf = displayed.spendingTrend ? Number(displayed.spendingTrend.today.slice(8, 10)) : 0;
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
      {daysLeft === 1 ? ' for the last day' : ` · ${daysLeft} days left`}
    </>
  ) : (
    headCaption
  );
  // In two columns the headline reads from the left; alone or stacked it stays centred.
  const beside = !stacked && legend.length > 0;
  const figure = (
    <HeroFigure
      periodKey={displayed.periodKey}
      label={figureLabel}
      amountMinor={headMinor}
      negative={headNeg}
      caption={headCaption}
      line={line}
      day={dayIso ? { name: weekdayDayMonth(dayIso), spentMinor: daySpent } : null}
      hasSum={slices.hasIncome}
      sumOpen={showWorking}
      onToggleSum={openWorking}
      onClearDay={() => {
        setSelDay(null);
      }}
      canStepForward={canStepForward}
      onStep={onStep}
      onChooseDay={dial ? () => setDayPickerOpen(true) : undefined}
      beside={beside}
    />
  );

  return (
    <View>
      {/* Only in two columns: at large text the figures stand under the headline, still in view as it leaves. */}
      <ReanimatedAnimated.View style={!stacked && fadeStyle}>
        <ReanimatedAnimated.View
          style={[styles.split, stacked && styles.splitStacked, slideStyle]}
          {...panHandlers}
        >
          <View
            style={[styles.figure, stacked && styles.figureStacked]}
            onLayout={(e: LayoutChangeEvent) => {
              const { y, height } = e.nativeEvent.layout;
              onFigureBottom?.(y + height);
            }}
          >
            {displayed.savedExpenseIds && (
              <JustAddedGlow ids={displayed.savedExpenseIds} surface="homeBalance" />
            )}
            {figure}
            {slices.hasIncome && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="How it adds up"
                accessibilityState={{ expanded: showWorking }}
                onPress={openWorking}
                hitSlop={SUM_SLOP}
                style={withPressed([styles.sumLink, beside && styles.besideLink])}
              >
                <Text style={styles.sumLinkText}>How it adds up</Text>
                <Feather name="chevron-right" size={15} color={summaryInk.link} />
              </Pressable>
            )}
          </View>
          {legend.length > 0 && (
            <View style={!stacked && styles.side}>
              <HeroLegend items={legend} />
            </View>
          )}
        </ReanimatedAnimated.View>
      </ReanimatedAnimated.View>
      <EntryButtons />
      <ModalSheet
        visible={showWorking && slices.hasIncome}
        onClose={() => setShowWorking(false)}
        title="How it adds up"
        subtitle={periodName(displayed.periodKey)}
      >
        <View style={styles.sumTile}>
          <HeroSum
            content={displayed}
            freeMinor={freeMinor}
            dueMinor={hasDue ? billsMinor : 0}
            hideAmounts={hideAmounts}
            open
            warm
          />
        </View>
      </ModalSheet>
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
