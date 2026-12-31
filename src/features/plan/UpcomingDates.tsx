import { PrimaryButton } from '@/components/PrimaryButton';
import { balanceStyles as balance, BalanceLabel } from '@/components/BalanceSummary';
import { ScaleButton } from '@/components/ScaleButton';
import { EmptyState } from '@/components/EmptyState';
import { ShortfallNotice } from './ShortfallNotice';
import type { AccountShortfall } from './accountShortfalls';
import { ChoiceRow } from '@/components/ChoiceRow';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { ActionSheet } from '@/components/ActionSheet';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { dayMonth, weekdayDayMonthMaybeYear } from '@/lib/dateLabels';
import { parseLocalIsoDate } from '@/lib/date';
import { homeInk } from '@/theme/ink';
import { formatMoney } from '@/lib/money';
import { withPressedTint } from '@/lib/pressed';
import { useStacked } from '@/hooks/useStacked';
import { useAccent } from '@/theme/AccentContext';
import { isMoneyIn, type Runway, type RunwayDay } from './runway';
import { PLAN_DAYS } from './planOverview';
import { themedStyles } from '@/theme/themedStyles';

type Mode = 'outgoing' | 'income';
/** The tallest bar in the card, in dp. */
const BAR_HEIGHT = 30;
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
  selection,
  onSelectionChange,
  onAdd,
}: {
  runway: Runway;
  shortfalls?: AccountShortfall[];
  /** The days to list for the picked mode: every date under "All", or the one picked. */
  renderDays: (days: RunwayDay[], mode: Mode) => React.ReactNode;
  /** YYYY-MM-DD: reference date for overdue payments. */
  today: string;
  currency?: string;
  selection: UpcomingSelection;
  onSelectionChange: (selection: UpcomingSelection) => void;
  /** Opens a new scheduled entry, from the button on an empty list. */
  onAdd?: () => void;
}) {
  const { accent } = useAccent();
  const stacked = useStacked();
  const [pickerOpen, setPickerOpen] = useState(false);
  const { mode } = selection;
  // By what is listed, not by the total: a day whose only payment was typed in already adds up to nothing.
  const dates = runway.days.filter((day) =>
    day.items.some((item) => isMoneyIn(item) === (mode === 'income'))
  );
  const picked = selection.dates[mode];
  // A date that left the window (or the other mode has none) falls back to the whole list.
  const index = dates.findIndex((day) => day.date === picked);
  const selected = dates[index];
  const shownDays = selected ? [selected] : dates;
  const amount = (day: RunwayDay) => (mode === 'income' ? day.inMinor : day.outMinor);
  const pickDate = (date: string) =>
    onSelectionChange({ ...selection, dates: { ...selection.dates, [mode]: date } });
  const reference = parseLocalIsoDate(today);
  // Keep the chart on the full window. Scope the amount and overdue count to the visible entries.
  const matchesDirection = (item: RunwayDay['items'][number]) => isMoneyIn(item) === (mode === 'income');
  const visibleItems = shownDays.flatMap((day) => day.items.filter(matchesDirection));
  const visibleTotal = shownDays.reduce((sum, day) => sum + amount(day), 0);
  const visibleCount = visibleItems.filter((item) => !item.typed).length;
  const countLabel = `${visibleCount} ${visibleCount === 1 ? 'payment' : 'payments'}`;
  const overdueMinor =
    mode === 'income'
      ? 0
      : visibleItems
          .filter((item) => item.dueDate < today && !item.typed)
          .reduce((sum, item) => sum + item.amountMinor, 0);
  // The chart spans the entire window even when the total is scoped to one date.
  const lateToday =
    mode === 'outgoing' &&
    dates.some(
      (day) =>
        day.date === today &&
        day.items.some((item) => matchesDirection(item) && item.dueDate < today && !item.typed)
    );
  const maxDay = Math.max(1, ...dates.map(amount));
  // Only the days money moves on, so the chart stays short however empty the month is.
  const columns = dates.map((day) => ({
    date: day.date,
    amount: amount(day),
    muted: !!selected && selected.date !== day.date,
    late: day.date === today && lateToday,
    height: Math.max(3, Math.round((amount(day) / maxDay) * BAR_HEIGHT)),
  }));
  const headLabel = selected
    ? `${mode === 'income' ? 'Expected' : 'Due'} · ${weekdayDayMonthMaybeYear(selected.date, reference)}`
    : mode === 'income'
      ? `Expected in ${PLAN_DAYS} days`
      : `Due in ${PLAN_DAYS} days`;
  const headSub = (
    <Text style={[s.heroSub, overdueMinor > 0 && s.heroSubLate]}>
      {visibleCount === 0
        ? mode === 'income'
          ? 'Nothing expected'
          : 'Nothing due'
        : overdueMinor > 0
          ? `${formatMoney(overdueMinor, currency)} overdue · ${countLabel}`
          : countLabel}
    </Text>
  );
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
        onChange={(value) => onSelectionChange({ ...selection, mode: value })}
      />
      <LinearGradient colors={[homeInk.panelTop, homeInk.panelBottom]} style={balance.card}>
        <BalanceLabel icon="calendar-clock">{headLabel}</BalanceLabel>
        <View style={s.head}>
          <Text
            style={[balance.figure, s.headFigure, stacked && s.headFigureStacked]}
            accessibilityLiveRegion="polite"
          >
            {formatMoney(visibleTotal, currency)}
          </Text>
          <View style={{ flex: 1 }} />
          {dates.length > 1 && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Choose scheduled date"
              accessibilityState={{ expanded: pickerOpen }}
              onPress={() => setPickerOpen(true)}
              hitSlop={4}
              style={withPressedTint(accent, s.calendar)}
            >
              <Feather name="calendar" size={18} color={theme.colors.link} />
            </Pressable>
          )}
        </View>
        {headSub}
        {columns.length > 0 && (
          <ScrollView
            testID="runway-chart"
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={s.columns}
          >
            {columns.map((column) => {
              const day = column.date === today ? 'Today' : dayMonth(column.date);
              const value = formatMoney(column.amount, currency);
              return (
                <Pressable
                  key={column.date}
                  testID={`runway-day-${column.date}`}
                  accessibilityRole="button"
                  accessibilityLabel={`${day}, ${value}`}
                  accessibilityState={{ selected: column.date === selected?.date }}
                  // Tapping the picked day again goes back to every date.
                  onPress={() => pickDate(column.date === selected?.date ? ALL : column.date)}
                  style={withPressedTint(accent, [s.column, column.muted && s.muted])}
                >
                  <Text style={s.columnValue}>{value}</Text>
                  <View style={s.plot}>
                    <View
                      style={[
                        s.bar,
                        {
                          height: column.height,
                          backgroundColor: column.late
                            ? theme.colors.expense
                            : mode === 'income'
                              ? theme.colors.incomeText
                              : theme.colors.link,
                        },
                      ]}
                    />
                  </View>
                  <Text style={s.columnDay}>{day}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        )}
        {selected && (
          <View style={s.picked}>
            {dates.length > 1 ? (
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
            ) : (
              <View />
            )}
            <Pressable
              testID={`${mode}-day-all`}
              accessibilityRole="button"
              accessibilityLabel="Show all dates"
              onPress={() => pickDate(ALL)}
              style={withPressedTint(accent, s.showAll)}
            >
              <Text style={s.showAllText}>Show all</Text>
            </Pressable>
          </View>
        )}
      </LinearGradient>
      {mode === 'outgoing' && !!shortfalls?.length && <ShortfallNotice gaps={shortfalls} today={today} />}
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
        renderDays(shownDays, mode)
      ) : (
        <View style={s.summary}>
          <EmptyState
            scene="calendar"
            title={mode === 'income' ? 'No scheduled income' : 'No scheduled payments'}
            subtitle={
              mode === 'income' ? 'Tap + Add and choose Income.' : 'Bills and EMIs you schedule show here.'
            }
          >
            {onAdd && <PrimaryButton title="Add a scheduled entry" onPress={onAdd} />}
          </EmptyState>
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
    head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10 },
    headFigure: { flexShrink: 1 },
    headFigureStacked: { flexGrow: 1, flexBasis: 0 },
    headText: { flexGrow: 1, flexShrink: 1, flexBasis: 110 },
    headTextStacked: { flexBasis: '100%' },
    calendar: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: homeInk.chip,
    },
    columns: { flexGrow: 1, marginTop: 6 },
    column: {
      flexGrow: 1,
      minWidth: 72,
      alignItems: 'center',
      paddingHorizontal: 2,
      borderRadius: 10,
    },
    muted: { opacity: theme.opacity.disabled },
    columnValue: {
      fontFamily: theme.font.bodyBold,
      fontSize: 12,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textPrimary,
    },
    plot: { height: BAR_HEIGHT + 2, justifyContent: 'flex-end' },
    bar: { width: 32, borderTopLeftRadius: 5, borderTopRightRadius: 5 },
    columnDay: {
      marginTop: 4,
      fontFamily: theme.font.body,
      fontSize: 11,
      color: theme.colors.home.secondaryText,
    },
    picked: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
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
    summary: {
      marginHorizontal: 16,
      padding: 12,
      gap: 8,
      borderRadius: theme.radius.lg,
      backgroundColor: theme.colors.home.surface,
    },
  })
);
