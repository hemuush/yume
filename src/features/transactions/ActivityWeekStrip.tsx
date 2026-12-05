import { View, Pressable, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import { compactMoney } from '@/lib/compactMoney';
import { haptics } from '@/lib/haptics';
import { parseLocalIsoDate } from '@/lib/date';
import { homeInk } from '@/features/home/homeInk';
import { themedStyles } from '@/theme/themedStyles';
import type { SpendBar } from './spendChart';

const SHORT_DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const INITIAL = 'SMTWTFS';
const BAR_MAX = 16;

export interface WeekFacts {
  averageMinor: number;
  /** The busiest day so far, or null when nothing was spent. */
  biggest: { date: string; minor: number } | null;
  topCategory: { name: string; minor: number } | null;
}

/** The week's daily average (over the days that have happened), its busiest day and its biggest category. */
export function weekFacts(bars: SpendBar[]): WeekFacts {
  const now = bars.find((b) => b.isCurrent)?.key ?? '9999-99-99';
  const counted = bars.filter((b) => !b.state && b.key <= now);
  const total = counted.reduce((sum, b) => sum + b.totalMinor, 0);
  let biggest: WeekFacts['biggest'] = null;
  const byCategory = new Map<string, { name: string; minor: number }>();
  for (const b of counted) {
    if (b.totalMinor > 0 && (!biggest || b.totalMinor > biggest.minor))
      biggest = { date: b.key, minor: b.totalMinor };
    for (const s of b.segments) {
      const have = byCategory.get(s.categoryId);
      byCategory.set(s.categoryId, { name: s.name, minor: (have?.minor ?? 0) + s.amountMinor });
    }
  }
  const top = [...byCategory.values()].sort((a, b) => b.minor - a.minor)[0] ?? null;
  return { averageMinor: counted.length ? Math.round(total / counted.length) : 0, biggest, topCategory: top };
}

/** The one line under the strip: "Avg ₹9k a day · Biggest Thu ₹29k · Top Rent ₹28k". */
export function weekFactsLine(facts: WeekFacts): string {
  const biggest = facts.biggest
    ? `${SHORT_DAY[parseLocalIsoDate(facts.biggest.date).getDay()]} ${compactMoney(facts.biggest.minor)}`
    : '—';
  const top = facts.topCategory ? `${facts.topCategory.name} ${compactMoney(facts.topCategory.minor)}` : '—';
  return `Avg ${compactMoney(facts.averageMinor)} a day · Biggest ${biggest} · Top ${top}`;
}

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
        const bar = day.future ? 4 : hideAmounts ? 8 : 4 + (day.totalMinor / peak) * (BAR_MAX - 4);
        return (
          <Pressable
            key={day.key}
            disabled={day.future || inert}
            onPress={() => {
              haptics.tap();
              onSelect(day.key);
            }}
            style={[styles.day, isSelected && styles.daySelected]}
            accessibilityRole="button"
            accessibilityState={{ selected: isSelected, disabled: day.future }}
            accessibilityLabel={`${SHORT_DAY[dt.getDay()]} ${dt.getDate()}${
              day.future || hideAmounts ? '' : `, ${formatMoney(day.totalMinor)}`
            }`}
          >
            <Text style={[styles.initial, day.future && styles.faint]}>{INITIAL[dt.getDay()]}</Text>
            <View
              style={[
                styles.num,
                isSelected && styles.numSelected,
                day.today && !isSelected && styles.numToday,
              ]}
            >
              <Text
                style={[styles.numText, day.future && styles.faint, isSelected && styles.numTextSelected]}
              >
                {dt.getDate()}
              </Text>
            </View>
            <View
              style={[
                styles.bar,
                { height: bar },
                { backgroundColor: isSelected ? homeInk.today : isPeak ? homeInk.tick : homeInk.rest },
                day.future && styles.barFuture,
              ]}
            />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    row: { flexDirection: 'row', gap: 4, paddingTop: 6 },
    day: {
      flex: 1,
      minHeight: 78,
      alignItems: 'center',
      justifyContent: 'flex-start',
      gap: 4,
      paddingTop: 9,
      borderRadius: 16,
    },
    daySelected: { backgroundColor: homeInk.chip },
    initial: { fontFamily: theme.font.bodyMedium, fontSize: 11, color: homeInk.secondary },
    faint: { color: homeInk.faint },
    num: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
    numSelected: { backgroundColor: homeInk.text },
    numToday: { borderWidth: 1.5, borderColor: homeInk.today },
    numText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: homeInk.text },
    numTextSelected: { color: homeInk.background, fontFamily: theme.font.bodyBold },
    bar: { width: '70%', maxWidth: 26, borderRadius: 4 },
    barFuture: { opacity: 0.5 },
  })
);
