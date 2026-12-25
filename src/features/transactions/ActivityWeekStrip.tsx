import { View, Pressable, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import { compactMoney } from '@/lib/compactMoney';
import { getScheme } from '@/theme/scheme';
import { themedStyles, themedValue } from '@/theme/themedStyles';
import { LinearGradient } from 'expo-linear-gradient';
import { withPressed } from '@/lib/pressed';
import { haptics } from '@/lib/haptics';
import { hexToRgba } from '@/lib/color';
import { parseLocalIsoDate } from '@/lib/date';
import { useStacked } from '@/hooks/useStacked';
import { homeInk } from '@/features/home/homeInk';
import type { SpendBar } from './spendChart';

const SHORT_DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** The tallest column, and the room above it for its amount. */
const BAR_MAX = 96;
export const WEEK_AREA = BAR_MAX + 26;
const AREA = WEEK_AREA;
const BAR_MIN = 10;

/** Columns above the daily average are deep, the rest pale; today is coral. */
const BAR_INK = themedValue(() =>
  getScheme() === 'dark'
    ? { above: ['#93A5FF', '#5B6FE0'], below: ['#465178', '#343D5E'], today: ['#FF9A84', '#E0624C'] }
    : { above: ['#5B6FE0', '#33409E'], below: ['#C3CCF6', '#A3AFEA'], today: ['#FF8266', '#D9452E'] }
) as { above: [string, string]; below: [string, string]; today: [string, string] };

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
 * The week as seven columns: what each day spent, on one baseline, with the daily average as a dashed line. Days above
 * the average are deep, the rest pale, today coral; the picked day (or today) wears its amount in a dark tag. Days to
 * come are a dot. With amounts hidden every column is the same, with no amounts or average. Tapping a day picks it.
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
  const stacked = useStacked();
  const elapsed = days.filter((d) => !d.future);
  const peak = Math.max(1, ...elapsed.map((d) => d.totalMinor));
  const average =
    !hideAmounts && elapsed.length > 1
      ? Math.round(elapsed.reduce((sum, d) => sum + d.totalMinor, 0) / elapsed.length)
      : 0;
  const averageHeight = (average / peak) * BAR_MAX;
  // The average is written over the last two columns while they are still to come, else under the chart.
  const labelInChart = !stacked && days.slice(-2).every((d) => d.future);
  const tagged = selected ?? days.find((d) => d.today)?.key;
  return (
    <View pointerEvents={inert ? 'none' : 'auto'}>
      <View style={styles.row}>
        {average > 0 && (
          <View pointerEvents="none" style={[styles.average, { top: AREA - averageHeight }]}>
            {Array.from({ length: 40 }, (_, i) => (
              <View key={i} style={styles.dash} />
            ))}
          </View>
        )}
        {average > 0 && labelInChart && (
          <Text
            pointerEvents="none"
            style={[styles.averageText, styles.averageOnChart, { top: AREA - averageHeight - 30 }]}
          >
            {`${formatMoney(average)}\ndaily average`}
          </Text>
        )}
        {days.map((day) => {
          const dt = parseLocalIsoDate(day.key);
          const isSelected = day.key === selected;
          const disabled = day.future || !!inert;
          const spent = !day.future && (hideAmounts || day.totalMinor > 0);
          const height = hideAmounts ? 28 : Math.max(BAR_MIN, (day.totalMinor / peak) * BAR_MAX);
          const ink = day.today
            ? BAR_INK.today
            : !hideAmounts && day.totalMinor > average
              ? BAR_INK.above
              : BAR_INK.below;
          return (
            <Pressable
              key={day.key}
              disabled={disabled}
              onPress={() => {
                if (disabled) return;
                haptics.tap();
                onSelect(day.key);
              }}
              style={withPressed([styles.day, isSelected && !day.today && styles.daySelected])}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected, disabled }}
              accessibilityHint={isSelected ? 'Show the full week' : undefined}
              accessibilityLabel={`${SHORT_DAY[dt.getDay()]} ${dt.getDate()}${
                day.future || hideAmounts ? '' : `, ${formatMoney(day.totalMinor)}`
              }`}
            >
              <View style={styles.area}>
                {!hideAmounts && !day.future && day.totalMinor > 0 && (
                  <View style={[styles.tag, day.key === tagged && styles.tagOn]}>
                    <Text
                      style={[styles.amount, day.key === tagged && styles.amountOn]}
                      numberOfLines={1}
                      maxFontSizeMultiplier={1.15}
                    >
                      {compactMoney(day.totalMinor)}
                    </Text>
                  </View>
                )}
                {spent ? (
                  <LinearGradient colors={ink} style={[styles.bar, { height }]} />
                ) : (
                  <View style={styles.dot} />
                )}
              </View>
              <Text style={[styles.name, day.future && styles.faint]}>{SHORT_DAY[dt.getDay()]}</Text>
              <View
                style={[
                  styles.num,
                  isSelected && styles.numSelected,
                  isSelected && day.today && styles.numSelectedToday,
                ]}
              >
                <Text
                  style={[
                    styles.numText,
                    day.today && styles.numTextToday,
                    day.future && styles.faint,
                    isSelected && styles.numTextSelected,
                  ]}
                >
                  {dt.getDate()}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>
      {average > 0 && !labelInChart && (
        <Text
          style={[styles.averageText, styles.averageBelow]}
        >{`${formatMoney(average)} daily average`}</Text>
      )}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    row: { flexDirection: 'row', gap: 2 },
    day: {
      flex: 1,
      alignItems: 'center',
      paddingBottom: 4,
      borderRadius: 12,
      // Always a background (a 1 % tint): a rounded view that only gets its first background later shows square on Android.
      backgroundColor: hexToRgba(homeInk.tick, 0.01),
    },
    daySelected: { backgroundColor: homeInk.chip },
    area: {
      alignSelf: 'stretch',
      height: AREA,
      alignItems: 'center',
      justifyContent: 'flex-end',
      gap: 3,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: homeInk.divider,
    },
    tag: {
      paddingHorizontal: 4,
      paddingVertical: 2,
      borderRadius: 8,
      backgroundColor: hexToRgba(homeInk.tick, 0.01),
    },
    tagOn: { backgroundColor: homeInk.text },
    amount: {
      fontFamily: theme.font.bodyBold,
      fontSize: 11,
      lineHeight: 14,
      fontVariant: ['tabular-nums'],
      color: homeInk.secondary,
    },
    amountOn: { color: homeInk.background },
    bar: {
      width: '62%',
      maxWidth: 30,
      borderTopLeftRadius: 10,
      borderTopRightRadius: 10,
      borderBottomLeftRadius: 4,
      borderBottomRightRadius: 4,
    },
    dot: { width: 6, height: 6, borderRadius: 3, marginBottom: 2, backgroundColor: homeInk.rest },
    average: {
      position: 'absolute',
      left: 0,
      right: 0,
      height: 1,
      flexDirection: 'row',
      overflow: 'hidden',
      gap: 4,
    },
    dash: { width: 6, height: 1, backgroundColor: homeInk.rest },
    averageText: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 11,
      lineHeight: 13,
      color: homeInk.secondary,
    },
    averageOnChart: { position: 'absolute', right: 0, textAlign: 'right' },
    averageBelow: { textAlign: 'center', marginTop: 2 },
    name: {
      marginTop: 6,
      fontFamily: theme.font.bodyMedium,
      fontSize: 11,
      lineHeight: 14,
      color: homeInk.secondary,
    },
    faint: { color: homeInk.faint },
    num: {
      marginTop: 2,
      minWidth: 26,
      minHeight: 22,
      borderRadius: 8,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: hexToRgba(homeInk.tick, 0.01),
    },
    numSelected: { backgroundColor: homeInk.text },
    numSelectedToday: { backgroundColor: homeInk.today },
    numText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: homeInk.text },
    numTextToday: { color: homeInk.today },
    numTextSelected: { color: homeInk.background },
  })
);
