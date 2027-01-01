import { SwipeView } from '@/components/SwipeView';
import { FigureBlock, figureStyle } from '@/features/shared/FigureBlock';
import { FIGURE_SUB } from '@/constants/textStyles';
import { SCREEN } from '@/components/screenStyles';
import { PrimaryButton } from '@/components/PrimaryButton';
import { ScaleButton } from '@/components/ScaleButton';
import { EmptyState } from '@/components/EmptyState';
import { ShortfallNotice } from './ShortfallNotice';
import type { AccountShortfall } from './accountShortfalls';
import { ChoiceRow } from '@/components/ChoiceRow';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { ActionSheet } from '@/components/ActionSheet';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { dayMonth, weekdayDayMonthMaybeYear } from '@/lib/dateLabels';
import { parseLocalIsoDate } from '@/lib/date';
import { formatMoney } from '@/lib/money';
import { withPressed, withPressedTint } from '@/lib/pressed';
import { useAccent } from '@/theme/AccentContext';
import { isMoneyIn, type Runway, type RunwayDay } from './runway';
import { PLAN_DAYS } from './planOverview';
import { themedStyles } from '@/theme/themedStyles';

type Mode = 'outgoing' | 'income';
/** The tallest bar in the card, in dp. */
const BAR_HEIGHT = 44;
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
      <View>
        {dates.length > 1 && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Choose scheduled date"
            accessibilityState={{ expanded: pickerOpen }}
            onPress={() => setPickerOpen(true)}
            style={withPressed(s.calendar)}
          >
            <Feather name="calendar" size={20} color={theme.colors.link} />
          </Pressable>
        )}
        {/* A sideways drag on the total moves between Money out and Money in. The chart scrolls, so it is left out. */}
        <SwipeView
          testID="runway-swipe"
          onStep={(dir) => onSelectionChange({ ...selection, mode: dir > 0 ? 'income' : 'outgoing' })}
          canStepForward={mode === 'outgoing'}
          canStepBack={mode === 'income'}
        >
          <FigureBlock
            label={headLabel}
            figure={
              <Text
                style={figureStyle}
                numberOfLines={1}
                adjustsFontSizeToFit
                accessibilityLiveRegion="polite"
              >
                {formatMoney(visibleTotal, currency)}
              </Text>
            }
            sub={headSub}
          />
        </SwipeView>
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
                              : theme.colors.ink,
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
                        color={theme.colors.ink}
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
      </View>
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
    heroSub: { ...FIGURE_SUB, fontVariant: ['tabular-nums'] },
    heroSubLate: { fontFamily: theme.font.bodyBold, color: theme.colors.expenseText },
    // In the corner, beside the figure's label and drawn above the light; its icon ends on the gutter.
    calendar: {
      position: 'absolute',
      top: 4,
      right: SCREEN.gutter - 14,
      zIndex: 1,
      width: 48,
      height: 48,
      alignItems: 'center',
      justifyContent: 'center',
    },
    columns: { flexGrow: 1, marginTop: 16, paddingHorizontal: SCREEN.gutter },
    column: {
      flexGrow: 1,
      minWidth: 72,
      alignItems: 'center',
      paddingHorizontal: 2,
    },
    muted: { opacity: theme.opacity.disabled },
    columnValue: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 11,
      lineHeight: 16,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textPrimary,
    },
    plot: { height: BAR_HEIGHT + 2, justifyContent: 'flex-end' },
    bar: { width: 3, borderRadius: 1.5 },
    columnDay: {
      marginTop: 4,
      fontFamily: theme.font.body,
      fontSize: 11,
      lineHeight: 16,
      color: theme.colors.textSecondary,
    },
    picked: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 6,
      marginHorizontal: SCREEN.gutter,
    },
    modeRow: { marginHorizontal: SCREEN.gutter, marginTop: 8 },
    stepRow: { flexDirection: 'row', gap: 4 },
    step: {
      width: 44,
      height: 44,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: theme.colors.borderSoft,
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
    summary: { marginHorizontal: SCREEN.gutter },
  })
);
