import { BalanceLabel, balanceStyles as balance } from '@/components/BalanceSummary';
import { ScaleButton } from '@/components/ScaleButton';
import { EmptyState } from '@/components/EmptyState';
import { ShortfallNotice } from './ShortfallNotice';
import type { AccountShortfall } from './accountShortfalls';
import { ChoiceRow } from '@/components/ChoiceRow';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { ActionSheet } from '@/components/ActionSheet';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { dayMonth, weekdayDayMonthMaybeYear } from '@/lib/dateLabels';
import { daysBetween } from '@/lib/report/period';
import { addDaysToIsoDate, parseLocalIsoDate } from '@/lib/date';
import { homeInk } from '@/features/home/homeInk';
import { formatMoney } from '@/lib/money';
import { withPressedTint } from '@/lib/pressed';
import { useAccent } from '@/theme/AccentContext';
import type { Runway, RunwayDay } from './runway';
import { PLAN_DAYS } from './planOverview';
import { themedStyles } from '@/theme/themedStyles';

type Mode = 'outgoing' | 'income';
/** Show every scheduled date for this direction. */
const ALL = 'all';

export type UpcomingSelection = { mode: Mode; dates: Record<Mode, string> };

export function upcomingSelection(date?: string): UpcomingSelection {
  return { mode: 'outgoing', dates: { outgoing: date ?? ALL, income: ALL } };
}

/** Each direction keeps its own date selection. The summary always covers the whole window. */
export function UpcomingDates({
  runway,
  shortfalls,
  renderDays,
  today,
  currency,
  initialDate,
  selection,
  onSelectionChange,
}: {
  runway: Runway;
  shortfalls?: AccountShortfall[];
  /** The days to list for the picked mode: every date under "All", or the one picked. */
  renderDays?: (days: RunwayDay[], mode: Mode) => React.ReactNode;
  /** YYYY-MM-DD: reference date for overdue payments. */
  today?: string;
  currency?: string;
  initialDate?: string;
  selection?: UpcomingSelection;
  onSelectionChange?: (selection: UpcomingSelection) => void;
}) {
  const { accent } = useAccent();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [local, setLocal] = useState(() => upcomingSelection(initialDate));
  const current = selection ?? local;
  const { mode } = current;
  const update = onSelectionChange ?? setLocal;
  const dates = runway.days.filter((day) => (mode === 'income' ? day.inMinor : day.outMinor) > 0);
  const picked = current.dates[mode];
  // A date that left the window (or the other mode has none) falls back to the whole list.
  const index = dates.findIndex((day) => day.date === picked);
  const selected = dates[index];
  const shownDays = selected ? [selected] : dates;
  const amount = (day: RunwayDay) => (mode === 'income' ? day.inMinor : day.outMinor);
  const pickDate = (date: string) => update({ ...current, dates: { ...current.dates, [mode]: date } });
  const reference = today ? parseLocalIsoDate(today) : undefined;
  const [chartWidth, setChartWidth] = useState(0);
  // The dated day whose bar is closest to the tap; tapping the picked one again goes back to every date.
  const pickNearest = (x: number) => {
    if (!today || !chartWidth) return;
    const offset = (x / chartWidth) * (PLAN_DAYS + 1) - 0.5;
    const distance = (day: RunwayDay) => Math.abs(daysBetween(today, day.date) - offset);
    const nearest = dates.reduce((best, day) => (distance(day) < distance(best) ? day : best));
    pickDate(nearest.date === selected?.date ? ALL : nearest.date);
  };
  // Keep the chart on the full window. Scope the amount and overdue count to the visible entries.
  const matchesDirection = (item: RunwayDay['items'][number]) =>
    mode === 'income'
      ? item.kind === 'income' || item.transfer?.flow === 'in'
      : item.kind === 'bill' || item.kind === 'emi' || item.transfer?.flow === 'out';
  const visibleItems = shownDays.flatMap((day) => day.items.filter(matchesDirection));
  const visibleTotal = shownDays.reduce((sum, day) => sum + amount(day), 0);
  const visibleCount = visibleItems.length;
  const overdueMinor =
    mode === 'income' || !today
      ? 0
      : visibleItems.filter((item) => item.dueDate < today).reduce((sum, item) => sum + item.amountMinor, 0);
  // The chart spans the entire window even when the total is scoped to one date.
  const lateToday =
    mode === 'outgoing' &&
    !!today &&
    dates.some(
      (day) => day.date === today && day.items.some((item) => matchesDirection(item) && item.dueDate < today)
    );
  const maxDay = Math.max(1, ...dates.map(amount));
  const bars = Array.from({ length: PLAN_DAYS + 1 }, (_, i) => {
    const date = today ? addDaysToIsoDate(today, i) : '';
    const day = dates.find((d) => d.date === date);
    const value = day ? amount(day) : 0;
    return {
      amount: value,
      muted: !!selected && selected.date !== date,
      late: i === 0 && lateToday,
      height: value ? Math.max(8, Math.round((value / maxDay) * 44)) : 3,
    };
  });
  return (
    <View testID="runway" style={s.root}>
      <ChoiceRow<Mode>
        label="Schedule direction"
        style={s.modeRow}
        options={[
          { value: 'outgoing', label: 'Money out' },
          { value: 'income', label: 'Money in' },
        ]}
        value={mode}
        onChange={(value) => update({ ...current, mode: value })}
      />
      {today && (
        <LinearGradient colors={[homeInk.panelTop, homeInk.panelBottom]} style={balance.card}>
          <BalanceLabel icon="calendar-clock-outline">
            {selected
              ? `${mode === 'income' ? 'Expected' : 'Due'} · ${weekdayDayMonthMaybeYear(selected.date, reference)}`
              : mode === 'income'
                ? `Expected in the next ${PLAN_DAYS} days`
                : `Due in the next ${PLAN_DAYS} days`}
          </BalanceLabel>
          <Text style={balance.figure} accessibilityLiveRegion="polite">
            {formatMoney(visibleTotal, currency)}
          </Text>
          <Text style={[s.heroSub, overdueMinor > 0 && s.heroSubLate]}>
            {visibleCount === 0
              ? mode === 'income'
                ? 'Nothing expected'
                : 'Nothing due'
              : overdueMinor > 0
                ? `${formatMoney(overdueMinor, currency)} overdue · ${visibleCount} ${visibleCount === 1 ? 'payment' : 'payments'}`
                : `${visibleCount} ${visibleCount === 1 ? 'entry' : 'entries'}`}
          </Text>
          {dates.length > 0 && (
            <>
              {/* A finger is wider than a bar, so the whole chart takes the tap and picks the nearest date. */}
              <Pressable
                testID="runway-chart"
                accessible={false}
                importantForAccessibility="no-hide-descendants"
                onLayout={(e) => setChartWidth(e.nativeEvent.layout.width)}
                onPress={(e) => pickNearest(e.nativeEvent.locationX)}
              >
                <View style={s.bars}>
                  {bars.map((bar, i) => (
                    <View
                      key={i}
                      style={[
                        s.bar,
                        {
                          height: bar.height,
                          opacity: bar.muted ? 0.35 : 1,
                          backgroundColor: bar.amount
                            ? bar.late
                              ? theme.colors.expense
                              : mode === 'income'
                                ? theme.colors.incomeText
                                : theme.colors.link
                            : theme.colors.home.edge,
                        },
                      ]}
                    />
                  ))}
                </View>
              </Pressable>
              <View style={s.barLabels} accessible={false} importantForAccessibility="no-hide-descendants">
                {[0, 10, 20, PLAN_DAYS].map((offset) => {
                  const label = offset === 0 ? 'Today' : dayMonth(addDaysToIsoDate(today, offset));
                  return (
                    <Text key={offset} style={s.barLabel}>
                      {label}
                    </Text>
                  );
                })}
              </View>
              {dates.length > 1 && <Text style={s.hint}>Tap a bar to see that day</Text>}
            </>
          )}
        </LinearGradient>
      )}
      {mode === 'outgoing' && today && !!shortfalls?.length && (
        <ShortfallNotice gaps={shortfalls} today={today} />
      )}
      {(dates.length > 1 || selected) && (
        <View style={[s.total, !selected && s.totalEnd]}>
          {selected && dates.length > 1 && (
            <View style={s.stepRow}>
              {([-1, 1] as const).map((delta) => {
                const day = dates[index + delta];
                return (
                  <ScaleButton
                    key={delta}
                    accessibilityRole="button"
                    accessibilityLabel={delta < 0 ? 'Previous scheduled date' : 'Next scheduled date'}
                    accessibilityState={{ disabled: !day }}
                    disabled={!day}
                    onPress={() => day && pickDate(day.date)}
                    style={[s.step, !day && s.disabled]}
                  >
                    <Feather
                      name={delta < 0 ? 'chevron-left' : 'chevron-right'}
                      size={18}
                      color={homeInk.link}
                    />
                  </ScaleButton>
                );
              })}
            </View>
          )}
          {dates.length > 1 && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Choose scheduled date"
              accessibilityState={{ expanded: pickerOpen }}
              onPress={() => setPickerOpen(true)}
              style={withPressedTint(accent, s.choose)}
            >
              <Feather name="calendar" size={16} color={theme.colors.link} />
              <Text style={s.showAllText}>{selected ? 'Change date' : 'Choose date'}</Text>
              <Feather name="chevron-down" size={15} color={theme.colors.link} />
            </Pressable>
          )}
          {selected && (
            <Pressable
              testID={`${mode}-day-all`}
              accessibilityRole="button"
              accessibilityLabel="Show all dates"
              onPress={() => pickDate(ALL)}
              style={withPressedTint(accent, s.showAll)}
            >
              <Text style={s.showAllText}>Show all</Text>
            </Pressable>
          )}
        </View>
      )}
      {pickerOpen && (
        <ActionSheet
          visible
          title={mode === 'income' ? 'Money in by date' : 'Money out by date'}
          onClose={() => setPickerOpen(false)}
          items={dates.map((day) => ({
            key: day.date,
            icon: day.date === selected?.date ? 'check' : 'calendar',
            label: `${day.date === today ? 'Today' : weekdayDayMonthMaybeYear(day.date, reference)} · ${formatMoney(amount(day), currency)}`,
            onPress: () => pickDate(day.date),
          }))}
        />
      )}
      {dates.length > 0 ? (
        <>
          {renderDays ? (
            renderDays(shownDays, mode)
          ) : (
            <View style={s.summary} accessibilityLiveRegion="polite">
              {shownDays.map((day) => (
                <View key={day.date} style={s.summaryDay}>
                  <Text style={s.dateLabel}>
                    {weekdayDayMonthMaybeYear(day.date, reference)} · {formatMoney(amount(day), currency)}{' '}
                    {mode === 'income' ? 'expected' : 'due'}
                  </Text>
                  <Text style={s.caption}>
                    {day.items
                      .filter((item) =>
                        mode === 'income'
                          ? item.kind === 'income' || item.transfer?.flow === 'in'
                          : item.kind === 'bill' || item.kind === 'emi' || item.transfer?.flow === 'out'
                      )
                      .map((item) => item.title)
                      .join(' · ')}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </>
      ) : (
        <View style={s.summary}>
          <EmptyState
            scene="calendar"
            title={mode === 'income' ? 'No scheduled income' : 'No upcoming outgoing payments'}
            subtitle={
              mode === 'income'
                ? 'Add recurring income from the Add menu.'
                : 'New scheduled bills and EMIs will appear here.'
            }
          />
        </View>
      )}
    </View>
  );
}
const s = themedStyles(() =>
  StyleSheet.create({
    root: { gap: 6 },
    heroSub: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textSecondary },
    heroSubLate: { fontFamily: theme.font.bodyBold, color: theme.colors.expenseText },
    bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 2, height: 44, marginTop: 8 },
    bar: { flex: 1, borderRadius: 3 },
    barLabels: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 4,
      justifyContent: 'space-between',
      marginTop: 5,
    },
    barLabel: { fontFamily: theme.font.body, fontSize: 11, color: theme.colors.home.secondaryText },
    // A raised-pill tray, like Activity's Week/Month switch.
    modeRow: { marginHorizontal: 16 },
    stepRow: { flexDirection: 'row', gap: 4 },
    step: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: theme.colors.home.surface,
      justifyContent: 'center',
      alignItems: 'center',
    },
    disabled: { opacity: theme.opacity.disabled },
    choose: {
      maxWidth: '100%',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 8,
      minHeight: 44,
      borderRadius: 14,
      backgroundColor: homeInk.chip,
    },
    total: {
      flexWrap: 'wrap',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      columnGap: 8,
      marginHorizontal: 16,
    },
    totalEnd: { justifyContent: 'flex-end' },
    hint: {
      textAlign: 'center',
      marginTop: 4,
      fontFamily: theme.font.body,
      fontSize: 11,
      color: theme.colors.home.secondaryText,
    },
    showAll: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      maxWidth: '100%',
      minHeight: 44,
      justifyContent: 'center',
      paddingHorizontal: 8,
    },
    showAllText: { flexShrink: 1, fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.link },
    dateLabel: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.textPrimary },
    summary: {
      marginHorizontal: 16,
      padding: 12,
      gap: 8,
      borderRadius: theme.radius.lg,
      backgroundColor: theme.colors.home.surface,
    },
    summaryDay: { gap: 4 },
    caption: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textSecondary },
  })
);
