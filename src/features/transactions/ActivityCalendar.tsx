import { View, Pressable, StyleSheet } from 'react-native';
import { DayBead } from '@/components/DayBead';
import { DayFace } from '@/components/DayFace';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import { withPressed } from '@/lib/pressed';
import { haptics } from '@/lib/haptics';
import { addDaysToIsoDate, parseLocalIsoDate } from '@/lib/date';
import { longMonth, longWeekday } from '@/lib/dateLabels';
import { themedStyles } from '@/theme/themedStyles';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/** How large the bead under a day is: the share of the month's busiest day, eased so quiet days still show. */
export function heatShare(minor: number, peak: number): number {
  return peak > 0 && minor > 0 ? Math.pow(Math.min(1, minor / peak), 0.7) : 0;
}

/**
 * The month as a calendar. Under each day is a bead as large as what was spent that day, as on Home's ring: today's is
 * coral, and an open circle marks a day with a bill due. The picked day is a disc of sky, days to come are faint (one
 * with an entry dated ahead can be picked too). Tapping a day picks it (Activity then lists that day). With amounts
 * hidden every past day has the same bead, so the pattern of spending is not shown either.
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
            const share = future ? 0 : hideAmounts ? 0.3 : heatShare(minor, peak);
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
                <DayFace
                  day={day}
                  today={date === today}
                  picked={isSelected}
                  faint={future && !coming && !hasBill}
                >
                  <DayBead share={share} today={date === today} bill={hasBill} />
                </DayFace>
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
    cell: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  })
);
