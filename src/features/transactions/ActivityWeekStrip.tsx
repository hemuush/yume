import { View, Pressable, StyleSheet } from 'react-native';
import { Capsule, capsuleFill } from '@/components/Capsule';
import { DASHED_LINE, DashedLine } from '@/components/DashedLine';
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
/** Beside Activity's figure a day's column is narrow, so it is named by its first letter (today stays "Today"). */
const LETTER_DAY = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
/** A day's capsule, and the line of amounts above the seven of them. */
export const WEEK_TRACK = 72;
/** The capsule's height when the strip stands beside the figure, on half the tile. */
export const COMPACT_TRACK = 44;
const AMOUNTS = 20;
export const WEEK_AREA = AMOUNTS + WEEK_TRACK;
/** How full every past day's capsule is while amounts are hidden. */
const HIDDEN_SHARE = 0.25;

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
 * The week as seven capsules, like Home's last 7 days: each as full as what its day spent, with the amount above it and
 * a dashed line across them at the daily average (`ActivityHero` names it below). The picked day is in the logo's coral,
 * today while none is picked. Days to come are empty. With amounts hidden every past day is alike, with no amounts or
 * average. Tapping a day picks it.
 */
export function ActivityWeekStrip({
  days,
  selected,
  hideAmounts,
  onSelect,
  inert = false,
  compact = false,
}: {
  days: StripDay[];
  selected: string | null;
  hideAmounts: boolean;
  onSelect: (date: string) => void;
  /** A page that is only there to slide in: dates and nothing to press. */
  inert?: boolean;
  /** Beside the figure: shorter capsules and one-letter day names. */
  compact?: boolean;
}) {
  const track = compact ? COMPACT_TRACK : WEEK_TRACK;
  const area = AMOUNTS + track;
  const elapsed = days.filter((d) => !d.future);
  const peak = Math.max(1, ...elapsed.map((d) => d.totalMinor));
  const average = weekAverageMinor(days, hideAmounts);
  return (
    <View pointerEvents={inert ? 'none' : 'auto'}>
      <View style={styles.row}>
        {days.map((day) => {
          const dt = parseLocalIsoDate(day.key);
          const isSelected = day.key === selected;
          const coming = !!day.comingMinor;
          const disabled = (day.future && !coming) || !!inert;
          const share = day.future ? 0 : hideAmounts ? HIDDEN_SHARE : Math.max(0, day.totalMinor) / peak;
          const on = selected ? isSelected : day.today;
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
              <View style={styles.amountLine}>
                {share > 0 && !hideAmounts && (
                  <Text
                    style={[styles.amount, on && styles.labelOn]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={compact ? 0.7 : 0.8}
                    maxFontSizeMultiplier={1.15}
                  >
                    {compactMoney(day.totalMinor)}
                  </Text>
                )}
              </View>
              <Capsule share={share} height={track} on={on} />
              <Text
                style={[styles.name, on && styles.labelOn, day.future && !coming && styles.faint]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={compact ? 0.7 : 0.85}
                maxFontSizeMultiplier={1.15}
              >
                {day.today ? 'Today' : (compact ? LETTER_DAY : SHORT_DAY)[dt.getDay()]}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {average > 0 && (
        <View
          testID="week-average"
          pointerEvents="none"
          style={[styles.average, { top: area - capsuleFill(average / peak, track) - DASHED_LINE / 2 }]}
        >
          <DashedLine />
        </View>
      )}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    row: { flexDirection: 'row' },
    day: { flex: 1, minWidth: 0, alignItems: 'center' },
    amountLine: { alignSelf: 'stretch', height: AMOUNTS, justifyContent: 'flex-start' },
    average: { position: 'absolute', left: 0, right: 0, height: DASHED_LINE },
    amount: {
      textAlign: 'center',
      fontFamily: theme.font.bodyMedium,
      fontSize: 11,
      lineHeight: 14,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textSecondary,
    },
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
  })
);
