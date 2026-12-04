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

const TALL = 96;
const SHORT_DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export interface WeekFacts {
  averageMinor: number;
  /** The busiest day so far, or null when nothing was spent. */
  biggest: { date: string; minor: number } | null;
  topCategory: { name: string; minor: number } | null;
}

/** The week's daily average (over the days that have happened), its busiest day and its biggest category. */
export function weekFacts(bars: SpendBar[]): WeekFacts {
  const counted = bars.filter(
    (b) => !b.state && b.key <= (bars.find((x) => x.isCurrent)?.key ?? '9999-99-99')
  );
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
  return {
    averageMinor: counted.length ? Math.round(total / counted.length) : 0,
    biggest,
    topCategory: top,
  };
}

/**
 * The week as seven tall day columns: the busiest day and the picked one are labelled, a dashed line marks the daily
 * average, and three small facts sit under it. Tapping a column picks that day. With amounts hidden the columns are one
 * even height and the facts are left out.
 */
export function ActivityWeekColumns({
  bars,
  selected,
  hideAmounts,
  onSelect,
}: {
  bars: SpendBar[];
  selected: string | null;
  hideAmounts: boolean;
  onSelect: (date: string) => void;
}) {
  const facts = weekFacts(bars);
  const peak = Math.max(1, ...bars.filter((b) => !b.state).map((b) => b.totalMinor));
  const avgTop = TALL - (facts.averageMinor / peak) * TALL;
  return (
    <View style={styles.wrap}>
      <View style={styles.plot}>
        {!hideAmounts && facts.averageMinor > 0 && (
          <>
            <View style={[styles.avgLine, { top: 20 + avgTop }]} />
            <Text style={[styles.avgLabel, { top: 20 + avgTop - 15 }]}>
              avg {compactMoney(facts.averageMinor)}
            </Text>
          </>
        )}
        <View style={styles.cols}>
          {bars.map((bar) => {
            const future = bar.state === 'future' || bar.state === 'outside';
            const isSelected = bar.key === selected;
            const isPeak = !hideAmounts && !future && bar.totalMinor > 0 && bar.totalMinor === peak;
            const height = future ? 6 : hideAmounts ? 40 : 10 + (bar.totalMinor / peak) * (TALL - 10);
            const dt = parseLocalIsoDate(bar.key);
            return (
              <Pressable
                key={bar.key}
                disabled={future}
                onPress={() => {
                  haptics.tap();
                  onSelect(bar.key);
                }}
                style={[styles.col, isSelected && styles.colSelected]}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected, disabled: future }}
                accessibilityLabel={`${SHORT_DAY[dt.getDay()]} ${dt.getDate()}${
                  future || hideAmounts ? '' : `, ${formatMoney(bar.totalMinor)}`
                }`}
              >
                <Text style={[styles.value, (isSelected || isPeak) && styles.valueOn]}>
                  {!future && !hideAmounts && bar.totalMinor > 0 && (isSelected || isPeak)
                    ? compactMoney(bar.totalMinor)
                    : ' '}
                </Text>
                <View
                  style={[
                    styles.bar,
                    { height },
                    { backgroundColor: isSelected ? homeInk.today : isPeak ? homeInk.tick : homeInk.rest },
                    future && styles.barFuture,
                  ]}
                />
                <Text style={[styles.initial, future && styles.faint]}>{'SMTWTFS'[dt.getDay()]}</Text>
                <View
                  style={[
                    styles.num,
                    isSelected && styles.numSelected,
                    bar.isCurrent && !isSelected && styles.numToday,
                  ]}
                >
                  <Text
                    style={[styles.numText, future && styles.faint, isSelected && styles.numTextSelected]}
                  >
                    {dt.getDate()}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>
      {!hideAmounts && (
        <View style={styles.facts}>
          <Fact label="Daily average" value={formatMoney(facts.averageMinor)} />
          <Fact
            label="Biggest day"
            value={
              facts.biggest
                ? `${SHORT_DAY[parseLocalIsoDate(facts.biggest.date).getDay()]} ${compactMoney(facts.biggest.minor)}`
                : '—'
            }
          />
          <Fact
            label="Top category"
            value={
              facts.topCategory ? `${facts.topCategory.name} ${compactMoney(facts.topCategory.minor)}` : '—'
            }
          />
        </View>
      )}
    </View>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.fact} accessible accessibilityLabel={`${label}, ${value}`}>
      <Text style={styles.factLabel}>{label}</Text>
      <Text style={styles.factValue} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    wrap: { marginTop: 10 },
    plot: { height: TALL + 20 + 14 + 6 + 14 + 6 + 30 + 8, justifyContent: 'flex-end' },
    cols: { flexDirection: 'row', gap: 4, height: '100%', alignItems: 'flex-end' },
    col: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'flex-end',
      gap: 6,
      paddingBottom: 8,
      borderRadius: 16,
      height: '100%',
    },
    colSelected: { backgroundColor: homeInk.chip },
    value: { fontFamily: theme.font.bodyMedium, fontSize: 11, height: 14, color: homeInk.faint },
    valueOn: { color: homeInk.text },
    bar: { width: '100%', maxWidth: 26, borderRadius: 10 },
    barFuture: { opacity: 0.5 },
    initial: { fontFamily: theme.font.bodyMedium, fontSize: 11.5, color: homeInk.secondary },
    faint: { color: homeInk.faint },
    num: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
    numSelected: { backgroundColor: homeInk.text },
    numToday: { borderWidth: 1.5, borderColor: homeInk.today },
    numText: { fontFamily: theme.font.bodyMedium, fontSize: 13.5, color: homeInk.text },
    numTextSelected: { color: homeInk.background, fontFamily: theme.font.bodyBold },
    avgLine: {
      position: 'absolute',
      left: 0,
      right: 0,
      borderTopWidth: 1.5,
      borderStyle: 'dashed',
      borderColor: homeInk.rest,
    },
    avgLabel: {
      position: 'absolute',
      right: 2,
      fontFamily: theme.font.bodyMedium,
      fontSize: 11,
      color: homeInk.faint,
    },
    facts: { flexDirection: 'row', gap: 8, marginTop: 12 },
    fact: {
      flex: 1,
      borderRadius: 16,
      backgroundColor: homeInk.chip,
      paddingHorizontal: 11,
      paddingVertical: 9,
    },
    factLabel: { fontFamily: theme.font.bodyMedium, fontSize: 11.5, color: homeInk.faint },
    factValue: {
      fontFamily: theme.font.bodyBold,
      fontSize: 14,
      color: homeInk.text,
      fontVariant: ['tabular-nums'],
    },
  })
);
