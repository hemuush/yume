import { View, Pressable, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import { withPressed } from '@/lib/pressed';
import { haptics } from '@/lib/haptics';
import { hexToRgba } from '@/lib/color';
import { parseLocalIsoDate } from '@/lib/date';
import { homeInk } from '@/features/home/homeInk';
import { themedStyles } from '@/theme/themedStyles';
import type { SpendBar } from './spendChart';

const SHORT_DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const INITIAL = 'SMTWTFS';
const BAR_MAX = 12;

export interface StripDay {
  /** YYYY-MM-DD. */
  key: string;
  totalMinor: number;
  /** Not here yet, or a day of the neighbouring month: faint, and cannot be picked. */
  future: boolean;
  today: boolean;
}

/** A week's bars as strip days (an 'outside' or 'future' bar cannot be picked). */
export function stripDaysOf(bars: SpendBar[]): StripDay[] {
  const now = bars.find((b) => b.isCurrent)?.key;
  return bars.map((b) => ({
    key: b.key,
    totalMinor: b.totalMinor,
    future: b.state === 'future' || b.state === 'outside' || (now != null && b.key > now),
    today: b.isCurrent,
  }));
}

/**
 * The week as a compact strip of seven days: each is its weekday initial, its date in a circle and a short bar for
 * what was spent. The picked day gets a soft pill, the busiest day a darker bar. With amounts hidden every bar is the
 * same length. Tapping a day picks it.
 */
export function ActivityWeekStrip({
  days,
  selected,
  hideAmounts,
  onSelect,
  inert = false,
}: {
  days: StripDay[];
  selected: string | null;
  hideAmounts: boolean;
  onSelect: (date: string) => void;
  /** A page that is only there to slide in: dates and nothing to press. */
  inert?: boolean;
}) {
  const peak = Math.max(1, ...days.filter((d) => !d.future).map((d) => d.totalMinor));
  return (
    <View style={styles.row} pointerEvents={inert ? 'none' : 'auto'}>
      {days.map((day) => {
        const dt = parseLocalIsoDate(day.key);
        const isSelected = day.key === selected;
        const isPeak = !hideAmounts && !day.future && day.totalMinor > 0 && day.totalMinor === peak;
        const disabled = day.future || !!inert;
        const empty = !hideAmounts && day.totalMinor <= 0;
        const bar = day.future || empty ? 2 : hideAmounts ? 8 : 4 + (day.totalMinor / peak) * (BAR_MAX - 4);
        return (
          <Pressable
            key={day.key}
            disabled={disabled}
            onPress={() => {
              if (disabled) return;
              haptics.tap();
              onSelect(day.key);
            }}
            style={withPressed([styles.day, isSelected && styles.daySelected])}
            accessibilityRole="button"
            accessibilityState={{ selected: isSelected, disabled }}
            accessibilityHint={isSelected ? 'Show the full week' : undefined}
            accessibilityLabel={`${SHORT_DAY[dt.getDay()]} ${dt.getDate()}${
              day.future || hideAmounts ? '' : `, ${formatMoney(day.totalMinor)}`
            }`}
          >
            <Text style={[styles.initial, day.future && styles.faint]}>{INITIAL[dt.getDay()]}</Text>
            <View
              style={[
                styles.num,
                day.today && !isSelected && styles.numToday,
                isSelected && styles.numSelected,
              ]}
            >
              <Text
                style={[styles.numText, day.future && styles.faint, isSelected && styles.numTextSelected]}
              >
                {dt.getDate()}
              </Text>
            </View>
            <View style={styles.barTrack}>
              <View
                style={[
                  styles.bar,
                  { height: bar },
                  {
                    backgroundColor:
                      day.future || empty
                        ? homeInk.rest
                        : isSelected
                          ? homeInk.today
                          : isPeak
                            ? homeInk.tick
                            : hexToRgba(homeInk.tick, 0.68),
                  },
                  day.future && styles.barFuture,
                ]}
              />
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    row: { flexDirection: 'row', gap: 4, paddingTop: 2 },
    day: {
      flex: 1,
      minHeight: 60,
      alignItems: 'center',
      justifyContent: 'flex-start',
      gap: 2,
      paddingTop: 2,
      paddingBottom: 2,
      borderRadius: 12,
      // Always a background (a 1 % tint): a rounded view that only gets its first background later shows square on Android.
      backgroundColor: hexToRgba(homeInk.tick, 0.01),
    },
    daySelected: { backgroundColor: homeInk.chip },
    initial: { fontFamily: theme.font.bodyMedium, fontSize: 11, lineHeight: 14, color: homeInk.secondary },
    faint: { color: homeInk.faint },
    num: {
      minWidth: 24,
      minHeight: 24,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: hexToRgba(homeInk.tick, 0.01),
    },
    numSelected: { backgroundColor: homeInk.text },
    numToday: { borderWidth: 1.5, borderColor: homeInk.today },
    numText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: homeInk.text },
    numTextSelected: { color: homeInk.background, fontFamily: theme.font.bodyBold },
    barTrack: { width: '100%', height: BAR_MAX, justifyContent: 'flex-end', alignItems: 'center' },
    bar: { width: '56%', maxWidth: 20, borderRadius: 6 },
    barFuture: { opacity: 0.5 },
  })
);
