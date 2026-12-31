import { View, Pressable, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { formatMoneyDisplay } from '@/lib/money';
import { compactMoney } from '@/lib/compactMoney';
import { themedStyles } from '@/theme/themedStyles';
import { useAccent } from '@/theme/AccentContext';
import { withPressed } from '@/lib/pressed';
import { haptics } from '@/lib/haptics';
import { hexToRgba } from '@/lib/color';
import { parseLocalIsoDate } from '@/lib/date';
import { homeInk } from '@/theme/ink';
import type { SpendBar } from './spendChart';

const SHORT_DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** A capsule's height, and the room above it for the tagged day's amount. */
const BAR_MAX = 56;
export const WEEK_AREA = BAR_MAX + 24;
/** The least a day with any spending shows: a full round end. */
const BAR_MIN = 14;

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

/**
 * The week as seven capsules, drawn as Home draws its week: what each day spent fills its capsule, a dashed tick on
 * each marks the daily average, and one day (the picked one, else
 * today, else the biggest) turns deep and wears its amount. Days to
 * come are faint. With amounts hidden every capsule fills alike, with no amounts or average. Tapping a day picks it.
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
  const { accent } = useAccent();
  const elapsed = days.filter((d) => !d.future);
  const peak = Math.max(1, ...elapsed.map((d) => d.totalMinor));
  const average =
    !hideAmounts && elapsed.length > 1
      ? Math.round(elapsed.reduce((sum, d) => sum + d.totalMinor, 0) / elapsed.length)
      : 0;
  const averageHeight = (average / peak) * BAR_MAX;
  // The picked day; else today once it has spending; else the biggest day, so a quiet day or a past week still says
  // a figure. With amounts hidden there is no biggest to point at.
  const todayDay = days.find((d) => d.today);
  const biggest = elapsed.find((d) => d.totalMinor === peak);
  const tagged =
    selected ?? (hideAmounts || (todayDay && todayDay.totalMinor > 0) ? todayDay?.key : biggest?.key);
  return (
    <View pointerEvents={inert ? 'none' : 'auto'}>
      <View style={styles.row}>
        {days.map((day) => {
          const dt = parseLocalIsoDate(day.key);
          const isSelected = day.key === selected;
          const coming = !!day.comingMinor;
          const disabled = (day.future && !coming) || !!inert;
          const height = hideAmounts
            ? 28
            : day.totalMinor > 0
              ? Math.max(BAR_MIN, (day.totalMinor / peak) * BAR_MAX)
              : 0;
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
              accessibilityLabel={`${SHORT_DAY[dt.getDay()]} ${dt.getDate()}${day.today ? ', today' : ''}${
                coming ? ', coming' : ''
              }${
                (day.future && !coming) || hideAmounts
                  ? ''
                  : `, ${formatMoneyDisplay(day.comingMinor ?? day.totalMinor)}`
              }`}
            >
              <View style={styles.area}>
                <View
                  style={[
                    styles.track,
                    { backgroundColor: hexToRgba(accent, 0.2) },
                    isSelected && styles.trackOn,
                    day.future && !coming && styles.trackFuture,
                  ]}
                />
                {!day.future && height > 0 && (
                  <View
                    style={[
                      styles.bar,
                      {
                        height,
                        backgroundColor: isTagged ? theme.colors.link : hexToRgba(accent, 0.6),
                      },
                    ]}
                  />
                )}
                {average > 0 && <View style={[styles.averageTick, { bottom: averageHeight }]} />}
                {!hideAmounts && !day.future && isTagged && day.totalMinor > 0 && (
                  <View style={[styles.tagWrap, { bottom: height + 4 }]}>
                    <View style={styles.tag}>
                      <Text style={styles.amount} numberOfLines={1} maxFontSizeMultiplier={1.15}>
                        {compactMoney(day.totalMinor)}
                      </Text>
                    </View>
                  </View>
                )}
              </View>
              <Text
                style={[styles.name, isTagged && styles.labelOn, day.future && !coming && styles.faint]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.85}
                maxFontSizeMultiplier={1.15}
              >
                {day.today ? 'Today' : SHORT_DAY[dt.getDay()]}
              </Text>
              <Text style={[styles.numText, day.future && !coming && styles.faint]}>{dt.getDate()}</Text>
            </Pressable>
          );
        })}
      </View>
      {/* Always under the capsules, and its line is held while there is nothing to average, so the card keeps one
          height from week to week. */}
      <View style={styles.key}>
        {average > 0 && <View style={styles.swatch} />}
        <Text style={styles.averageText}>
          {average > 0 ? `Daily average ${formatMoneyDisplay(average)}` : ' '}
        </Text>
      </View>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    row: { flexDirection: 'row', gap: 6 },
    day: { flex: 1, minWidth: 0, alignItems: 'center', paddingBottom: 4 },
    area: { alignSelf: 'stretch', height: WEEK_AREA, alignItems: 'center', justifyContent: 'flex-end' },
    track: {
      position: 'absolute',
      bottom: 0,
      width: '100%',
      maxWidth: 28,
      height: BAR_MAX,
      borderRadius: 14,
      borderWidth: 1.5,
      borderColor: 'transparent',
    },
    trackOn: { borderColor: theme.colors.inkLine },
    trackFuture: { opacity: 0.45 },
    bar: { width: '100%', maxWidth: 28, borderRadius: 14 },
    averageTick: {
      position: 'absolute',
      width: '70%',
      maxWidth: 24,
      height: 0,
      borderTopWidth: 1.5,
      borderStyle: 'dashed',
      borderColor: theme.colors.inkOff,
    },
    // Wider than its column, so a long amount stays on one line.
    tagWrap: { position: 'absolute', left: -12, right: -12, alignItems: 'center' },
    tag: {
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 8,
      backgroundColor: theme.colors.action,
    },
    amount: {
      fontFamily: theme.font.bodyBold,
      fontSize: 11,
      lineHeight: 14,
      fontVariant: ['tabular-nums'],
      color: theme.colors.onInk,
    },
    name: {
      alignSelf: 'stretch',
      textAlign: 'center',
      marginTop: 6,
      fontFamily: theme.font.bodyMedium,
      fontSize: 11,
      lineHeight: 14,
      color: homeInk.secondary,
    },
    labelOn: { fontFamily: theme.font.bodyBold, color: homeInk.text },
    faint: { color: homeInk.faint },
    numText: { fontFamily: theme.font.bodyBold, fontSize: 13, lineHeight: 18, color: homeInk.text },
    key: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 2 },
    swatch: {
      width: 14,
      height: 0,
      borderTopWidth: 1.5,
      borderStyle: 'dashed',
      borderColor: theme.colors.inkOff,
    },
    averageText: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 11,
      lineHeight: 13,
      color: homeInk.secondary,
    },
  })
);
