import { memo, useMemo } from 'react';
import { withPressed } from '@/lib/pressed';
import { View, StyleSheet, Pressable } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { ScaleButton } from '@/components/ScaleButton';
import { Text } from '@/components/Text';
import { AccentRule } from '@/components/AccentRule';
import { homeInk } from '@/theme/ink';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';
import { parseLocalIsoDate } from '@/lib/date';
import { weekdayDayMonth, longWeekdayDayMonth } from '@/lib/dateLabels';
import { formatMoneyDisplay as money } from '@/lib/money';
import type { DailyExpensePoint } from '@/db/reports';
import type { DateRange } from '@/types';

const weekdays = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

// Use the signed daily series. A net refund is a separate mark, never extra spending.
export const SpendingCalendar = memo(function SpendingCalendar({
  range,
  today,
  points,
  selected,
  onOpen,
}: {
  range: DateRange;
  today: string;
  points?: DailyExpensePoint[];
  selected: string | null;
  onOpen: (iso: string) => void;
}) {
  const { days, peak, refunds } = useMemo(() => {
    const start = parseLocalIsoDate(range.start).getDay();
    const count = Number(range.end.slice(-2));
    const totals = new Map(points?.map((p) => [p.date, p.totalMinor]));
    const days = Array.from({ length: Math.ceil((start + count) / 7) * 7 }, (_, i) => {
      const day = i - start + 1;
      if (day < 1 || day > count) return null;
      const iso = range.start.slice(0, 8) + String(day).padStart(2, '0');
      return { iso, day, label: longWeekdayDayMonth(iso), amount: totals.get(iso) ?? 0 };
    });
    const elapsed = days.filter((d) => d != null && d.iso <= today);
    const peak = elapsed.reduce<(typeof days)[number]>(
      (best, d) => (d && d.amount > (best?.amount ?? 0) ? d : best),
      null
    );
    return { days, peak, refunds: elapsed.some((d) => d && d.amount < 0) };
  }, [range, points, today]);
  const c = theme.colors;
  return (
    <View style={s.card}>
      {peak ? (
        <ScaleButton
          style={s.top}
          accessibilityRole="button"
          accessibilityHint="Open entries for this day"
          onPress={() => onOpen(peak.iso)}
        >
          <View style={{ flex: 1, minWidth: 110 }}>
            <Text style={s.title}>Highest spending day</Text>
            <Text style={s.label}>{weekdayDayMonth(peak.iso)}</Text>
          </View>
          <Text style={s.title}>{money(peak.amount)}</Text>
          <Feather name="chevron-right" size={16} color={c.textSecondary} />
        </ScaleButton>
      ) : (
        <View style={s.top}>
          <Text style={s.label}>{points ? 'No days with net spending' : 'Updating daily spending…'}</Text>
        </View>
      )}
      <View style={s.grid}>
        {weekdays.map((day, i) => (
          <Text
            key={i}
            style={[s.label, s.weekday]}
            accessibilityElementsHidden
            importantForAccessibility="no"
          >
            {day}
          </Text>
        ))}
        {days.map((d, i) => {
          if (!d) return <View key={i} style={s.slot} />;
          const future = d.iso > today;
          const high = d === peak;
          const refund = d.amount < 0;
          const chosen = d.iso === selected;
          const ink = chosen ? c.background : refund ? c.incomeText : c.ink;
          const share = peak ? Math.max(0, d.amount) / peak.amount : 0;
          return (
            <Pressable
              key={d.iso}
              testID={'spending-day-' + d.iso}
              style={withPressed(s.slot)}
              disabled={future}
              accessibilityRole="button"
              accessibilityState={{ disabled: future, selected: d.iso === selected }}
              accessibilityLabel={
                d.label +
                (future
                  ? ', upcoming'
                  : !points
                    ? ''
                    : refund
                      ? ', net refund ' + money(-d.amount)
                      : ', net spending ' + money(d.amount))
              }
              onPress={future ? undefined : () => onOpen(d.iso)}
            >
              <View style={[s.tile, chosen && { backgroundColor: c.ink }]}>
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  style={[
                    s.day,
                    future && { color: homeInk.rest },
                    (high || d.iso === today) && { fontFamily: theme.font.bodyBold },
                    chosen && { fontFamily: theme.font.bodyBold, color: ink },
                  ]}
                >
                  {d.day}
                </Text>
                <View style={s.bar}>
                  {!future &&
                    (refund ? (
                      <Feather name="corner-up-left" size={10} color={ink} />
                    ) : share > 0 ? (
                      <View
                        style={{
                          backgroundColor: ink,
                          height: 2,
                          width: 6 + 12 * share,
                        }}
                      />
                    ) : null)}
                </View>
                {d.iso === today && !chosen && <AccentRule style={s.today} />}
              </View>
            </Pressable>
          );
        })}
      </View>
      {refunds && (
        <View style={s.caption}>
          <Feather name="bar-chart-2" size={14} color={c.link} />
          <Text style={s.label}>Daily spending</Text>
          <Feather name="corner-up-left" size={13} color={c.incomeText} />
          <Text style={s.label}>Net refund</Text>
        </View>
      )}
    </View>
  );
});
const s = themedStyles(() =>
  StyleSheet.create({
    card: { marginBottom: 12 },
    top: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 8,
      minHeight: 52,
      paddingVertical: 8,
      marginBottom: 8,
    },
    title: {
      fontSize: 15,
      lineHeight: 20,
      fontFamily: theme.font.bodyMedium,
      color: theme.colors.textPrimary,
    },
    label: { color: theme.colors.textSecondary, fontSize: 11, lineHeight: 16, fontFamily: theme.font.body },
    grid: { flexDirection: 'row', flexWrap: 'wrap' },
    weekday: { fontFamily: theme.font.bodyBold, width: '14.2857%', textAlign: 'center', paddingBottom: 4 },
    slot: { width: '14.2857%', minHeight: 44, alignItems: 'center', justifyContent: 'center' },
    tile: {
      width: 40,
      height: 40,
      borderRadius: 20,
      justifyContent: 'center',
      alignItems: 'center',
      paddingTop: 6,
    },
    day: {
      fontSize: 13,
      fontFamily: theme.font.body,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    today: { position: 'absolute', bottom: 0, width: 12 },
    bar: { height: 10, justifyContent: 'center', alignItems: 'center' },
    caption: {
      marginTop: 6,
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
      alignItems: 'center',
      justifyContent: 'center',
    },
  })
);
