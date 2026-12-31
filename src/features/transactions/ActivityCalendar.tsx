import { View, Pressable, StyleSheet } from 'react-native';
import { AccentRule } from '@/components/AccentRule';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { hexToRgba } from '@/lib/color';
import { formatMoney } from '@/lib/money';
import { withPressed } from '@/lib/pressed';
import { haptics } from '@/lib/haptics';
import { addDaysToIsoDate, parseLocalIsoDate } from '@/lib/date';
import { longMonth, longWeekday } from '@/lib/dateLabels';
import { themedStyles } from '@/theme/themedStyles';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/** How long the rule under a day is: the share of the month's busiest day, eased so quiet days still show. */
export function heatShare(minor: number, peak: number): number {
  return peak > 0 && minor > 0 ? Math.pow(Math.min(1, minor / peak), 0.7) : 0;
}

/**
 * The month as a calendar. Under each day is a short rule as long as what was spent that day (longer is more); today is
 * bold over the accent rule, the picked day is a disc of ink, days to come are faint (one with an entry dated ahead can
 * be picked too), and a small accent dot sits under each day a bill is due. Tapping a day picks it (Activity then lists
 * that day). With amounts hidden every past day has the same rule, so the pattern of spending is not shown either.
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
                    // Always a background, even for a plain day (a 1 % tint nobody can see): on Android a view that
                    // gets its first background after it was drawn loses its rounded corners and shows a square.
                    { backgroundColor: isSelected ? theme.colors.ink : hexToRgba(theme.colors.ink, 0.01) },
                  ]}
                >
                  <Text
                    style={[
                      styles.day,
                      future && !coming && styles.dayFuture,
                      date === today && styles.dayToday,
                      isSelected && styles.daySelected,
                    ]}
                  >
                    {day}
                  </Text>
                  {date === today ? (
                    <AccentRule style={styles.todayRule} onInk={isSelected} />
                  ) : (
                    share > 0 && !isSelected && <View style={[styles.spent, { width: 6 + 12 * share }]} />
                  )}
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
      fontFamily: theme.font.bodyBold,
      fontSize: 11,
      lineHeight: 16,
      paddingBottom: 4,
      color: theme.colors.textSecondary,
    },
    cell: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
    // Grows with large text, so a two-digit date never breaks inside it.
    circle: {
      minWidth: 34,
      minHeight: 34,
      borderRadius: theme.radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    day: { fontFamily: theme.font.body, fontSize: 13, color: theme.colors.textPrimary },
    dayFuture: { color: theme.colors.textMuted, opacity: 0.55 },
    dayToday: { fontFamily: theme.font.bodyBold },
    daySelected: { color: theme.colors.background, fontFamily: theme.font.bodyBold },
    todayRule: { position: 'absolute', bottom: 5, width: 12 },
    spent: {
      position: 'absolute',
      bottom: 2,
      height: 2,
      borderRadius: 1,
      backgroundColor: theme.colors.ink,
    },
    bill: {
      position: 'absolute',
      bottom: 0,
      width: 4,
      height: 4,
      borderRadius: 2,
      backgroundColor: theme.colors.today,
    },
  })
);
