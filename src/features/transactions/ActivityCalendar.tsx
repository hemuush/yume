import { View, Pressable, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { hexToRgba } from '@/lib/color';
import { formatMoney } from '@/lib/money';
import { withPressed } from '@/lib/pressed';
import { haptics } from '@/lib/haptics';
import { addDaysToIsoDate, parseLocalIsoDate } from '@/lib/date';
import { longMonth, longWeekday } from '@/lib/dateLabels';
import { homeInk } from '@/theme/ink';
import { themedStyles } from '@/theme/themedStyles';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/** How dark a day's circle is: the share of the month's busiest day, eased so quiet days still show. */
export function heatShare(minor: number, peak: number): number {
  return peak > 0 && minor > 0 ? Math.pow(Math.min(1, minor / peak), 0.7) : 0;
}

/**
 * The month as a calendar. Each day is a circle tinted by what was spent that day (darker is more), today wears a coral
 * ring, the picked day is solid, days to come are plain (one with an entry dated ahead can be picked too), and a small coral dot sits under each day a bill is due. Tapping
 * a day picks it (Activity then lists that day). With amounts hidden every past day is one flat tint, so the pattern of
 * spending is not shown either.
 */
export function ActivityCalendar({
  monthStart,
  monthEnd,
  daily,
  today,
  selected,
  billDays,
  hideAmounts,
  onSelect,
  inert = false,
}: {
  /** YYYY-MM-DD of the month's first day. */
  monthStart: string;
  monthEnd: string;
  daily: ReadonlyMap<string, number>;
  today: string;
  selected: string | null;
  billDays?: ReadonlySet<string>;
  hideAmounts: boolean;
  onSelect: (date: string) => void;
  /** A page that is only there to slide in: dates and nothing to press. */
  inert?: boolean;
}) {
  // Sunday first, so a row here is one of the weeks the Week view steps through (and as every other calendar).
  const lead = parseLocalIsoDate(monthStart).getDay();
  const days: string[] = [];
  for (let d = monthStart; d <= monthEnd; d = addDaysToIsoDate(d, 1)) days.push(d);
  let peak = 0;
  for (const d of days) if (d <= today) peak = Math.max(peak, daily.get(d) ?? 0);
  const cells: (string | null)[] = [...Array<null>(lead).fill(null), ...days];
  while (cells.length % 7) cells.push(null);
  const rows: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));
  return (
    <View style={styles.wrap} pointerEvents={inert ? 'none' : 'auto'}>
      <View style={styles.row} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {WEEKDAYS.map((w, i) => (
          <Text key={i} style={styles.weekday}>
            {w}
          </Text>
        ))}
      </View>
      {rows.map((row, r) => (
        <View key={r} style={styles.row}>
          {row.map((date, c) => {
            if (!date) return <View key={`blank-${r}-${c}`} style={styles.cell} />;
            const minor = daily.get(date) ?? 0;
            const future = date > today;
            // Dated ahead: listed below, so it can be picked, but it is not part of the pattern of spending.
            const coming = future && minor > 0;
            const disabled = (future && !coming) || inert;
            const isSelected = !disabled && date === selected;
            const share = hideAmounts ? (future ? 0 : 0.3) : future ? 0 : heatShare(minor, peak);
            const day = Number(date.slice(8));
            const hasBill = billDays?.has(date);
            const spoken = [
              `${longWeekday(date)} ${day} ${longMonth(date)}`,
              date === today ? 'today' : null,
              coming ? 'coming' : null,
              (!future || coming) && !hideAmounts ? formatMoney(minor) : null,
              hasBill ? 'bill due' : null,
            ]
              .filter(Boolean)
              .join(', ');
            return (
              <Pressable
                key={date}
                style={withPressed(styles.cell)}
                accessibilityRole="button"
                accessibilityLabel={spoken}
                accessibilityState={{ selected: isSelected, disabled }}
                accessibilityHint={isSelected ? 'Show the full month' : undefined}
                disabled={disabled}
                onPress={() => {
                  if (disabled) return;
                  haptics.tap();
                  onSelect(date);
                }}
              >
                <View
                  style={[
                    styles.circle,
                    // Always a background, even for a day to come (a 1 % tint nobody can see): on Android a view that
                    // gets its first background after it was drawn loses its rounded corners and shows a square.
                    !isSelected && {
                      backgroundColor: hexToRgba(homeInk.tick, future && !coming ? 0.01 : 0.1 + 0.55 * share),
                    },
                    isSelected && styles.circleSelected,
                    date === today && !isSelected && styles.circleToday,
                  ]}
                >
                  <Text
                    style={[
                      styles.day,
                      future && !coming && styles.dayFuture,
                      isSelected && styles.daySelected,
                      !hideAmounts && minor > 0 && minor === peak && styles.dayPeak,
                    ]}
                  >
                    {day}
                  </Text>
                </View>
                {hasBill && <View style={styles.bill} />}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    wrap: { marginTop: 2 },
    row: { flexDirection: 'row' },
    weekday: {
      flex: 1,
      textAlign: 'center',
      fontFamily: theme.font.bodyMedium,
      fontSize: 12,
      paddingBottom: 2,
      color: homeInk.secondary,
    },
    cell: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
    // Grows with large text, so a two-digit date never breaks inside it.
    circle: {
      minWidth: 28,
      minHeight: 28,
      borderRadius: theme.radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    // The picked day lifts a little, with a soft shadow under it.
    circleSelected: {
      backgroundColor: homeInk.text,
      transform: [{ scale: 1.06 }],
      boxShadow: '0px 4px 12px rgba(10, 20, 48, 0.28)',
    },
    circleToday: { borderWidth: 1.5, borderColor: homeInk.today },
    day: { fontFamily: theme.font.bodyMedium, fontSize: 12, color: homeInk.text },
    dayFuture: { color: homeInk.faint },
    daySelected: { color: homeInk.background, fontFamily: theme.font.bodyBold },
    dayPeak: { fontFamily: theme.font.bodyBold },
    bill: {
      position: 'absolute',
      bottom: 0,
      width: 4,
      height: 4,
      borderRadius: 2,
      backgroundColor: homeInk.today,
    },
  })
);
