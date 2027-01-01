import { View, Pressable, StyleSheet } from 'react-native';
import Svg, { Line } from 'react-native-svg';
import { AccentRule } from '@/components/AccentRule';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { formatMoneyDisplay } from '@/lib/money';
import { compactMoney } from '@/lib/compactMoney';
import { themedStyles } from '@/theme/themedStyles';
import { withPressed } from '@/lib/pressed';
import { haptics } from '@/lib/haptics';
import { parseLocalIsoDate } from '@/lib/date';
import type { SpendBar } from './spendChart';

const SHORT_DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** The tallest column's height, and the room above it for that day's amount. */
const BAR_MAX = 88;
export const WEEK_AREA = BAR_MAX + 22;
/** The least a day with any spending shows. */
const BAR_MIN = 4;
/** Every past day's height while amounts are hidden. */
const BAR_HIDDEN = 28;

interface StripDay {
  /** YYYY-MM-DD. */
  key: string;
  totalMinor: number;
  /** Not here yet, or a day of the neighbouring month: faint, and cannot be picked. */
  future: boolean;
  /** What an entry dated ahead on this future day comes to: it can be picked, but fills no bar. */
  comingMinor?: number;
  today: boolean;
}

/** A week's bars as strip days (an 'outside' or 'future' bar cannot be picked). */
export function stripDaysOf(bars: SpendBar[], daily?: ReadonlyMap<string, number>): StripDay[] {
  const now = bars.find((b) => b.isCurrent)?.key;
  return bars.map((b) => ({
    key: b.key,
    totalMinor: b.totalMinor,
    future: b.state === 'future' || b.state === 'outside' || (now != null && b.key > now),
    today: b.isCurrent,
    ...(b.state === 'future' && daily?.get(b.key) ? { comingMinor: daily.get(b.key) } : {}),
  }));
}

/** What an average day of the week has cost so far; 0 while there is nothing to average, or amounts are hidden. */
export function weekAverageMinor(days: StripDay[], hideAmounts: boolean): number {
  const elapsed = days.filter((d) => !d.future);
  return !hideAmounts && elapsed.length > 1
    ? Math.round(elapsed.reduce((sum, d) => sum + d.totalMinor, 0) / elapsed.length)
    : 0;
}

/**
 * The week as seven thin columns, each wearing what its day spent, with a dotted line across them at the daily
 * average (`ActivityHero` names it below). Today's column is in the accent. Picking a day rests the others and puts
 * the short accent rule under its name. Days to come are faint. With amounts hidden every past day's column is alike,
 * with no amounts or average. Tapping a day picks it.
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
  const average = weekAverageMinor(days, hideAmounts);
  const averageHeight = (average / peak) * BAR_MAX;
  return (
    <View pointerEvents={inert ? 'none' : 'auto'}>
      <View style={styles.row}>
        {days.map((day) => {
          const dt = parseLocalIsoDate(day.key);
          const isSelected = day.key === selected;
          const coming = !!day.comingMinor;
          const disabled = (day.future && !coming) || !!inert;
          const height = hideAmounts
            ? BAR_HIDDEN
            : day.totalMinor > 0
              ? Math.max(BAR_MIN, (day.totalMinor / peak) * BAR_MAX)
              : 0;
          const resting = selected != null && !isSelected;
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
              accessibilityLabel={`${SHORT_DAY[dt.getDay()]} ${dt.getDate()}${day.today ? ', today' : ''}${
                coming ? ', coming' : ''
              }${
                (day.future && !coming) || hideAmounts
                  ? ''
                  : `, ${formatMoneyDisplay(day.comingMinor ?? day.totalMinor)}`
              }`}
            >
              <View style={styles.area}>
                {!day.future && height > 0 && (
                  <>
                    {!hideAmounts && (
                      <Text
                        style={[styles.amount, resting && styles.quiet]}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.8}
                        maxFontSizeMultiplier={1.15}
                      >
                        {compactMoney(day.totalMinor)}
                      </Text>
                    )}
                    <View
                      style={[
                        styles.bar,
                        { height },
                        day.today && styles.barToday,
                        resting && styles.barResting,
                      ]}
                    />
                  </>
                )}
              </View>
              <Text
                style={[
                  styles.name,
                  (selected ? isSelected : day.today) && styles.labelOn,
                  day.future && !coming && styles.faint,
                ]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.85}
                maxFontSizeMultiplier={1.15}
              >
                {day.today ? 'Today' : SHORT_DAY[dt.getDay()]}
              </Text>
              <View style={styles.mark}>{isSelected && <AccentRule />}</View>
            </Pressable>
          );
        })}
      </View>
      {average > 0 && (
        <View pointerEvents="none" style={[styles.average, { top: WEEK_AREA - averageHeight }]}>
          <Svg width="100%" height={2}>
            <Line
              x1="0"
              y1="1"
              x2="100%"
              y2="1"
              stroke={theme.colors.textMuted}
              strokeWidth={1}
              strokeDasharray="2 5"
              opacity={0.6}
            />
          </Svg>
        </View>
      )}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    row: { flexDirection: 'row' },
    day: { flex: 1, minWidth: 0, alignItems: 'center' },
    area: { alignSelf: 'stretch', height: WEEK_AREA, alignItems: 'center', justifyContent: 'flex-end' },
    bar: { width: 3, borderRadius: 1.5, backgroundColor: theme.colors.data },
    barToday: { backgroundColor: theme.colors.today },
    barResting: { opacity: 0.35 },
    average: { position: 'absolute', left: 0, right: 0, height: 2 },
    amount: {
      alignSelf: 'stretch',
      textAlign: 'center',
      marginBottom: 4,
      fontFamily: theme.font.bodyMedium,
      fontSize: 11,
      lineHeight: 14,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textPrimary,
    },
    quiet: { color: theme.colors.textMuted },
    name: {
      alignSelf: 'stretch',
      textAlign: 'center',
      marginTop: 8,
      fontFamily: theme.font.body,
      fontSize: 11,
      lineHeight: 14,
      color: theme.colors.textSecondary,
    },
    labelOn: { fontFamily: theme.font.bodyBold, color: theme.colors.textPrimary },
    faint: { color: theme.colors.textMuted, opacity: 0.6 },
    // Held whether or not a day is picked, so picking one moves nothing.
    mark: { height: 8, justifyContent: 'center' },
  })
);
