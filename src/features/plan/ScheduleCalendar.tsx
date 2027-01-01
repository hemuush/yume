import { useState } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { AccentRule } from '@/components/AccentRule';
import { ModalSheet } from '@/components/ModalSheet';
import { SwipeView } from '@/components/SwipeView';
import { Text } from '@/components/Text';
import { SECTION_TITLE } from '@/constants/textStyles';
import { theme } from '@/constants/theme';
import { addMonthsToIsoDate } from '@/lib/date';
import { longDate, longMonthYear, weekdayDayMonthMaybeYear } from '@/lib/dateLabels';
import { gridRows } from '@/lib/gridRows';
import { haptics } from '@/lib/haptics';
import { formatMoney } from '@/lib/money';
import { withPressed } from '@/lib/pressed';
import { themedStyles } from '@/theme/themedStyles';
import { isMoneyIn, type RunwayDay } from './runway';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export interface PaidDay {
  date: string;
  amountMinor: number;
}

interface DayMarks {
  paidMinor: number;
  comingMinor: number;
  lateMinor: number;
  count: number;
}

const NO_MARKS: DayMarks = { paidMinor: 0, comingMinor: 0, lateMinor: 0, count: 0 };

/** What each date holds: what was paid, what is coming and what is late. */
function marksByDate(days: RunwayDay[], paid: PaidDay[], mode: 'outgoing' | 'income', today: string) {
  const marks = new Map<string, DayMarks>();
  const at = (date: string) => {
    const found = marks.get(date) ?? { ...NO_MARKS };
    marks.set(date, found);
    return found;
  };
  for (const entry of paid) at(entry.date).paidMinor += entry.amountMinor;
  for (const day of days) {
    for (const item of day.items) {
      if (item.typed || isMoneyIn(item) !== (mode === 'income')) continue;
      const mark = at(item.dueDate);
      mark.count += 1;
      // Money coming in has no late tone on Scheduled either.
      if (item.dueDate < today && mode === 'outgoing') mark.lateMinor += item.amountMinor;
      else mark.comingMinor += item.amountMinor;
    }
  }
  return marks;
}

/**
 * Scheduled's month: every date with what was paid (a tick), what is coming (a dot) and what is late (a red dot).
 * Tapping a date says what it holds; one with something still due can be shown on the page.
 */
export function ScheduleCalendar({
  mode,
  days,
  paid,
  today,
  picked,
  currency,
  onShow,
  onClose,
}: {
  mode: 'outgoing' | 'income';
  /** The days Scheduled lists. */
  days: RunwayDay[];
  /** What has been paid (or has come in) this month. */
  paid: PaidDay[];
  today: string;
  /** The date the page is showing, when it is showing one. */
  picked?: string;
  currency?: string;
  /** Show the listed day with this date on the page. */
  onShow: (date: string) => void;
  onClose: () => void;
}) {
  const marks = marksByDate(days, paid, mode, today);
  const dates = [...marks.keys()].sort();
  const firstMonth = [today, ...dates].sort()[0].slice(0, 7);
  const lastMonth = [today, ...dates].sort().slice(-1)[0].slice(0, 7);
  const start = picked ?? dates.find((date) => date >= today) ?? dates[0] ?? today;
  const [selected, setSelected] = useState(start);
  const [viewMonth, setViewMonth] = useState(start.slice(0, 7));

  const [year, month] = viewMonth.split('-').map(Number);
  const cells = Array.from(
    { length: new Date(year, month, 0).getDate() },
    (_, i) => `${viewMonth}-${String(i + 1).padStart(2, '0')}`
  );
  const weeks = gridRows(cells, new Date(year, month - 1, 1).getDay(), 7);
  const canBack = viewMonth > firstMonth;
  const canForward = viewMonth < lastMonth;
  const step = (by: number) => {
    haptics.tap();
    setViewMonth(addMonthsToIsoDate(`${viewMonth}-01`, by).slice(0, 7));
  };

  const money = (minor: number) => formatMoney(minor, currency);
  const paidWord = mode === 'income' ? 'received' : 'paid';
  const say = (mark: DayMarks) =>
    [
      mark.paidMinor > 0 && `${money(mark.paidMinor)} ${paidWord}`,
      mark.comingMinor > 0 && `${money(mark.comingMinor)} coming`,
      mark.lateMinor > 0 && `${money(mark.lateMinor)} late`,
    ]
      .filter(Boolean)
      .join(' · ') || 'Nothing scheduled';
  const held = marks.get(selected) ?? NO_MARKS;
  // Overdue entries are listed under today.
  const listed = held.count > 0 ? (selected < today ? today : selected) : undefined;
  const canShow = !!listed && days.some((day) => day.date === listed);

  return (
    <ModalSheet
      visible
      onClose={onClose}
      title={mode === 'income' ? 'Money in by date' : 'Money out by date'}
    >
      <View style={s.calendar}>
        <View style={s.header}>
          <Pressable
            onPress={() => step(-1)}
            disabled={!canBack}
            style={withPressed([s.nav, !canBack && s.atLimit])}
            accessibilityRole="button"
            accessibilityLabel="Previous month"
            accessibilityState={{ disabled: !canBack }}
          >
            <Feather name="chevron-left" size={20} color={theme.colors.ink} />
          </Pressable>
          <Text style={s.month} accessibilityRole="header">
            {longMonthYear(`${viewMonth}-01`)}
          </Text>
          <Pressable
            onPress={() => step(1)}
            disabled={!canForward}
            style={withPressed([s.nav, !canForward && s.atLimit])}
            accessibilityRole="button"
            accessibilityLabel="Next month"
            accessibilityState={{ disabled: !canForward }}
          >
            <Feather name="chevron-right" size={20} color={theme.colors.ink} />
          </Pressable>
        </View>
        <SwipeView
          onStep={(dir) => step(dir)}
          canStepForward={canForward}
          canStepBack={canBack}
          contextKey="schedule"
        >
          <View style={s.row} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {WEEKDAYS.map((weekday, i) => (
              <Text key={i} style={[s.slot, s.weekday]}>
                {weekday}
              </Text>
            ))}
          </View>
          {weeks.map((week, r) => (
            <View key={r} style={s.row}>
              {week.map((iso, c) => {
                if (iso === null) return <View key={`blank-${c}`} style={s.slot} />;
                const mark = marks.get(iso) ?? NO_MARKS;
                const chosen = iso === selected;
                return (
                  <Pressable
                    key={iso}
                    testID={`schedule-date-${iso}`}
                    style={[s.slot, s.cell]}
                    onPress={() => {
                      haptics.tap();
                      setSelected(iso);
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: chosen }}
                    accessibilityLabel={`${longDate(iso)}${iso === today ? ', today' : ''}, ${say(mark)}`}
                  >
                    <View style={[s.day, chosen && s.picked]}>
                      <Text style={[s.dayText, chosen && s.onPicked]}>{Number(iso.slice(8))}</Text>
                      {iso === today && <AccentRule style={s.todayRule} onInk={chosen} />}
                    </View>
                    <View style={s.mark}>
                      {mark.lateMinor > 0 ? (
                        <View style={[s.dot, s.late]} />
                      ) : mark.comingMinor > 0 ? (
                        <View style={s.dot} />
                      ) : mark.paidMinor > 0 ? (
                        <Feather name="check" size={11} color={theme.colors.incomeText} />
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </SwipeView>
        <View style={s.key}>
          <View style={s.keyItem}>
            <Feather name="check" size={12} color={theme.colors.incomeText} />
            <Text style={s.keyText}>{mode === 'income' ? 'Received' : 'Paid'}</Text>
          </View>
          <View style={s.keyItem}>
            <View style={s.dot} />
            <Text style={s.keyText}>Coming</Text>
          </View>
          {mode === 'outgoing' && (
            <View style={s.keyItem}>
              <View style={[s.dot, s.late]} />
              <Text style={s.keyText}>Late</Text>
            </View>
          )}
        </View>
        <View style={s.detail}>
          <Text style={s.detailText} accessibilityLiveRegion="polite">
            {`${weekdayDayMonthMaybeYear(selected, new Date())} · ${say(held)}`}
          </Text>
          {canShow && (
            <Pressable
              testID="schedule-date-show"
              onPress={() => {
                haptics.tap();
                onShow(listed!);
                onClose();
              }}
              style={withPressed(s.show)}
              accessibilityRole="button"
            >
              <Text style={s.showText}>Show this day</Text>
            </Pressable>
          )}
        </View>
      </View>
    </ModalSheet>
  );
}

const s = themedStyles(() =>
  StyleSheet.create({
    calendar: { width: '100%', maxWidth: 420, alignSelf: 'center' },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
    nav: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    atLimit: { opacity: theme.opacity.limit },
    month: { ...SECTION_TITLE, flexShrink: 1, minWidth: 150, textAlign: 'center' },
    row: { flexDirection: 'row' },
    slot: { flex: 1, minWidth: 0 },
    weekday: {
      textAlign: 'center',
      fontFamily: theme.font.bodyBold,
      fontSize: 11,
      color: theme.colors.textMuted,
      marginBottom: 4,
    },
    cell: { alignItems: 'center', minHeight: 48, paddingVertical: 2 },
    day: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
    picked: { backgroundColor: theme.colors.action },
    dayText: { fontFamily: theme.font.body, fontSize: 13, color: theme.colors.textPrimary },
    onPicked: { color: theme.colors.onInk },
    todayRule: { position: 'absolute', bottom: 3 },
    mark: { height: 12, alignItems: 'center', justifyContent: 'center' },
    dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: theme.colors.data },
    late: { backgroundColor: theme.colors.expense },
    key: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 16, marginTop: 8 },
    keyItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    keyText: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textSecondary },
    detail: {
      marginTop: 12,
      paddingTop: 12,
      borderTopWidth: 1,
      borderTopColor: theme.colors.borderSoft,
      alignItems: 'center',
    },
    detailText: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      lineHeight: 20,
      textAlign: 'center',
      fontVariant: ['tabular-nums'],
      color: theme.colors.textPrimary,
    },
    show: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
    showText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.link },
  })
);
