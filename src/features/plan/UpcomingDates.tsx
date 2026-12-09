import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { weekdayDayMonthMaybeYear } from '@/lib/dateLabels';
import { addDaysToIsoDate, parseLocalIsoDate } from '@/lib/date';
import { homeInk } from '@/features/home/homeInk';
import { formatMoney } from '@/lib/money';
import { withPressedTint } from '@/lib/pressed';
import { useAccent } from '@/theme/AccentContext';
import type { Runway, RunwayDay } from './runway';
import { PLAN_DAYS } from './planOverview';
import { themedStyles } from '@/theme/themedStyles';

type Mode = 'outgoing' | 'income';
/** The first chip: every date in the window, one list under day headings. */
const ALL = 'all';

export type UpcomingSelection = { mode: Mode; dates: Record<Mode, string> };

export function upcomingSelection(date?: string): UpcomingSelection {
  return { mode: 'outgoing', dates: { outgoing: date ?? ALL, income: ALL } };
}

/**
 * Only dates with scheduled outgoing payments or income; no empty days, balances or carried totals. A pill
 * switch picks money out or scheduled income, a strip of date pills (with "All" first) picks which days to
 * list, and `renderDays` draws them. A date with something late or close carries a small dot.
 */
export function UpcomingDates({
  runway,
  renderDays,
  today,
  currency,
  initialDate,
  selection,
  onSelectionChange,
}: {
  runway: Runway;
  /** The days to list for the picked mode: every date under "All", or the one picked. */
  renderDays?: (days: RunwayDay[], mode: Mode) => React.ReactNode;
  /** YYYY-MM-DD: lets a date pill mark late or close payments. */
  today?: string;
  currency?: string;
  initialDate?: string;
  selection?: UpcomingSelection;
  onSelectionChange?: (selection: UpcomingSelection) => void;
}) {
  const { accent } = useAccent();
  const [local, setLocal] = useState(() => upcomingSelection(initialDate));
  const current = selection ?? local;
  const { mode } = current;
  const update = onSelectionChange ?? setLocal;
  const dates = runway.days.filter((day) => (mode === 'income' ? day.inMinor : day.outMinor) > 0);
  const picked = current.dates[mode];
  // A date that left the window (or the other mode has none) falls back to the whole list.
  const selected = picked === ALL ? undefined : dates.find((day) => day.date === picked);
  const shownDays = selected ? [selected] : dates;
  const amount = (day: RunwayDay) => (mode === 'income' ? day.inMinor : day.outMinor);
  const total = shownDays.reduce((sum, day) => sum + amount(day), 0);
  const reference = today ? parseLocalIsoDate(today) : undefined;
  // The hero counts the whole window for the picked mode, whichever date is shown below.
  const outgoing = (item: RunwayDay['items'][number]) =>
    mode === 'income'
      ? item.kind === 'income' || item.transfer?.flow === 'in'
      : item.kind === 'bill' || item.kind === 'emi' || item.transfer?.flow === 'out';
  const windowItems = dates.flatMap((day) => day.items.filter(outgoing));
  const windowTotal = dates.reduce((sum, day) => sum + amount(day), 0);
  const windowCount = windowItems.length;
  const overdueMinor =
    mode === 'income' || !today
      ? 0
      : windowItems.filter((item) => item.dueDate < today).reduce((sum, item) => sum + item.amountMinor, 0);
  const maxDay = Math.max(1, ...dates.map(amount));
  const bars = Array.from({ length: PLAN_DAYS + 1 }, (_, i) => {
    const date = today ? addDaysToIsoDate(today, i) : '';
    const day = dates.find((d) => d.date === date);
    const value = day ? amount(day) : 0;
    return {
      amount: value,
      late: i === 0 && overdueMinor > 0,
      height: value ? Math.max(8, Math.round((value / maxDay) * 44)) : 3,
    };
  });
  return (
    <View testID="runway" style={s.root}>
      {today && (
        <LinearGradient colors={[homeInk.panelTop, homeInk.panelBottom]} style={s.hero}>
          <Text style={s.heroLabel}>
            {mode === 'income'
              ? `Expected in the next ${PLAN_DAYS} days`
              : `Due in the next ${PLAN_DAYS} days`}
          </Text>
          <Text style={s.heroFigure} accessibilityLiveRegion="polite">
            {formatMoney(windowTotal, currency)}
          </Text>
          <Text style={[s.heroSub, overdueMinor > 0 && s.heroSubLate]}>
            {windowCount === 0
              ? mode === 'income'
                ? 'Nothing expected'
                : 'Nothing due'
              : overdueMinor > 0
                ? `${formatMoney(overdueMinor, currency)} overdue · ${windowCount} payments`
                : `${windowCount} ${windowCount === 1 ? 'entry' : 'entries'}`}
          </Text>
          <View style={s.bars} accessible={false} importantForAccessibility="no-hide-descendants">
            {bars.map((bar, i) => (
              <View
                key={i}
                style={[
                  s.bar,
                  {
                    height: bar.height,
                    backgroundColor: bar.amount
                      ? bar.late
                        ? theme.colors.expense
                        : theme.colors.link
                      : theme.colors.home.edge,
                  },
                ]}
              />
            ))}
          </View>
          <View style={s.barLabels} accessible={false} importantForAccessibility="no-hide-descendants">
            {['Today', '+10 days', '+20 days', '+30 days'].map((label) => (
              <Text key={label} style={s.barLabel}>
                {label}
              </Text>
            ))}
          </View>
        </LinearGradient>
      )}
      <View style={s.modeRow} accessibilityRole="radiogroup" accessibilityLabel="Schedule direction">
        {(['outgoing', 'income'] as const).map((value) => (
          <Pressable
            key={value}
            accessibilityRole="radio"
            accessibilityState={{ checked: mode === value }}
            onPress={() => {
              if (value !== mode) update({ ...current, mode: value });
            }}
            style={withPressedTint(accent, [s.mode, mode === value && s.modeOn])}
          >
            <Text style={[s.modeLabel, mode === value && s.modeLabelOn]}>
              {value === 'outgoing' ? 'Money out' : 'Money in'}
            </Text>
          </Pressable>
        ))}
      </View>
      {selected && (
        <View style={s.total}>
          <Text style={s.caption}>
            {weekdayDayMonthMaybeYear(selected.date, reference)} · {formatMoney(total, currency)}
          </Text>
          <Pressable
            testID={`${mode}-day-all`}
            accessibilityRole="button"
            accessibilityLabel="Show all dates"
            onPress={() => update({ ...current, dates: { ...current.dates, [mode]: ALL } })}
            style={s.showAll}
          >
            <Text style={s.showAllText}>Show all</Text>
          </Pressable>
        </View>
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
          <Text style={s.dateLabel}>
            {mode === 'income' ? 'No scheduled income' : 'No upcoming outgoing payments'}
          </Text>
          <Text style={s.caption}>
            {mode === 'income'
              ? 'Add recurring income from the Add menu.'
              : 'New scheduled bills and EMIs will appear here.'}
          </Text>
        </View>
      )}
    </View>
  );
}
const s = themedStyles(() =>
  StyleSheet.create({
    root: { gap: 10 },
    hero: {
      marginHorizontal: 16,
      paddingHorizontal: 16,
      paddingTop: 14,
      paddingBottom: 12,
      borderRadius: 26,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      ...theme.shadow.card,
    },
    heroLabel: { fontFamily: theme.font.body, fontSize: 13, color: theme.colors.textSecondary },
    heroFigure: {
      fontFamily: theme.font.bodyBold,
      fontSize: 34,
      lineHeight: 40,
      letterSpacing: -1.2,
      fontVariant: ['tabular-nums'],
      color: theme.colors.ink,
    },
    heroSub: { fontFamily: theme.font.body, fontSize: 12.5, color: theme.colors.textSecondary },
    heroSubLate: { fontFamily: theme.font.bodyBold, color: theme.colors.expenseText },
    bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 2, height: 44, marginTop: 14 },
    bar: { flex: 1, borderRadius: 3 },
    barLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 5 },
    barLabel: { fontFamily: theme.font.body, fontSize: 11, color: theme.colors.home.secondaryText },
    // A raised-pill tray, like Activity's Week/Month switch.
    modeRow: {
      marginHorizontal: 16,
      flexDirection: 'row',
      padding: 2,
      borderRadius: theme.radius.pill,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      backgroundColor: theme.colors.home.control,
    },
    mode: {
      flex: 1,
      minWidth: 0,
      minHeight: 44,
      paddingHorizontal: 4,
      justifyContent: 'center',
      alignItems: 'center',
      borderRadius: theme.radius.pill,
    },
    modeOn: { backgroundColor: theme.colors.home.surface, ...theme.shadow.tray },
    modeLabel: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 13.5,
      color: theme.colors.home.secondaryText,
      textAlign: 'center',
    },
    modeLabelOn: { color: theme.colors.ink },
    total: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      columnGap: 8,
      marginHorizontal: 20,
    },
    showAll: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
    showAllText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.link },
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
