import { View, Pressable, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import { compactMoney } from '@/lib/compactMoney';
import { getScheme } from '@/theme/scheme';
import { themedStyles, themedValue } from '@/theme/themedStyles';
import { withPressed } from '@/lib/pressed';
import { haptics } from '@/lib/haptics';
import { hexToRgba } from '@/lib/color';
import { parseLocalIsoDate } from '@/lib/date';
import { homeInk } from '@/theme/ink';
import type { SpendBar } from './spendChart';

const SHORT_DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** The tallest column, and the room above it for its amount. */
const BAR_MAX = 44;
export const WEEK_AREA = BAR_MAX + 16;
const AREA = WEEK_AREA;
const BAR_MIN = 8;
/** The room at the right for the daily average. */
const AVERAGE_W = 44;

/** Every column is pale but one: the picked day, or today while none is picked. */
const BAR_INK = themedValue(() =>
  getScheme() === 'dark' ? { rest: '#465178', on: '#5B6FE0' } : { rest: '#C3CCF6', on: '#33409E' }
) as { rest: string; on: string };

interface StripDay {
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
 * The week as seven small columns: what each day spent, on one baseline, with the daily average as a dashed line and its
 * figure at the right. One column is deep and wears its amount (the picked day, else today); the rest are pale. Days to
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
  const elapsed = days.filter((d) => !d.future);
  const peak = Math.max(1, ...elapsed.map((d) => d.totalMinor));
  const average =
    !hideAmounts && elapsed.length > 1
      ? Math.round(elapsed.reduce((sum, d) => sum + d.totalMinor, 0) / elapsed.length)
      : 0;
  const averageHeight = (average / peak) * BAR_MAX;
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
        {days.map((day) => {
          const dt = parseLocalIsoDate(day.key);
          const isSelected = day.key === selected;
          const disabled = day.future || !!inert;
          const spent = !day.future && (hideAmounts || day.totalMinor > 0);
          const height = hideAmounts ? 28 : Math.max(BAR_MIN, (day.totalMinor / peak) * BAR_MAX);
          const isTagged = day.key === tagged;
          return (
            <Pressable
              key={day.key}
              disabled={disabled}
              onPress={() => {
                if (disabled) return;
                haptics.tap();
                onSelect(day.key);
              }}
              style={withPressed(styles.day)}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected, disabled }}
              accessibilityHint={isSelected ? 'Show the full week' : undefined}
              accessibilityLabel={`${SHORT_DAY[dt.getDay()]} ${dt.getDate()}${
                day.future || hideAmounts ? '' : `, ${formatMoney(day.totalMinor)}`
              }`}
            >
              <View style={styles.area}>
                {!hideAmounts && !day.future && isTagged && day.totalMinor > 0 && (
                  <Text style={styles.amount} numberOfLines={1} maxFontSizeMultiplier={1.15}>
                    {compactMoney(day.totalMinor)}
                  </Text>
                )}
                {spent ? (
                  <View
                    style={[styles.bar, { height, backgroundColor: isTagged ? BAR_INK.on : BAR_INK.rest }]}
                  />
                ) : (
                  <View style={styles.dot} />
                )}
              </View>
              <Text style={[styles.name, day.future && styles.faint]}>{SHORT_DAY[dt.getDay()]}</Text>
              <View style={[styles.num, isSelected && styles.numSelected]}>
                <Text
                  style={[
                    styles.numText,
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
      {average > 0 && (
        <View
          accessible
          accessibilityLabel={`${formatMoney(average)} daily average`}
          style={[styles.averageSide, { top: AREA - averageHeight - 13 }]}
        >
          <Text style={styles.averageText} maxFontSizeMultiplier={1.15}>
            avg
          </Text>
          <Text
            style={styles.averageText}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
            maxFontSizeMultiplier={1.15}
          >
            {formatMoney(average)}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    // The average's room is kept while there is none, so the columns stay put from week to week.
    row: { flexDirection: 'row', gap: 2, paddingRight: AVERAGE_W },
    day: {
      flex: 1,
      alignItems: 'center',
      paddingBottom: 4,
    },
    area: {
      alignSelf: 'stretch',
      height: AREA,
      alignItems: 'center',
      justifyContent: 'flex-end',
      gap: 3,
    },
    amount: {
      fontFamily: theme.font.bodyBold,
      fontSize: 11,
      lineHeight: 13,
      fontVariant: ['tabular-nums'],
      color: homeInk.text,
    },
    bar: { width: 12, borderRadius: 6 },
    dot: { width: 6, height: 6, borderRadius: 3, marginBottom: 2, backgroundColor: homeInk.rest },
    average: {
      position: 'absolute',
      left: 0,
      right: AVERAGE_W,
      height: 1,
      flexDirection: 'row',
      overflow: 'hidden',
      gap: 4,
    },
    dash: { width: 6, height: 1, backgroundColor: homeInk.divider },
    averageSide: { position: 'absolute', right: 0, width: AVERAGE_W - 4, alignItems: 'flex-end' },
    averageText: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 11,
      lineHeight: 13,
      color: homeInk.secondary,
      fontVariant: ['tabular-nums'],
    },
    name: {
      marginTop: 4,
      fontFamily: theme.font.bodyMedium,
      fontSize: 11,
      lineHeight: 13,
      color: homeInk.secondary,
    },
    faint: { color: homeInk.faint },
    num: {
      minWidth: 22,
      minHeight: 18,
      borderRadius: 7,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: hexToRgba(homeInk.tick, 0.01),
    },
    numSelected: { backgroundColor: homeInk.text },
    numText: { fontFamily: theme.font.bodyBold, fontSize: 12, lineHeight: 18, color: homeInk.text },
    numTextSelected: { color: homeInk.background },
  })
);
