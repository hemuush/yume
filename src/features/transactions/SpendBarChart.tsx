import { View, Pressable, StyleSheet, useWindowDimensions } from 'react-native';
import { Capsule, capsuleFill } from '@/components/Capsule';
import { DASHED_LINE, DashedKey, DashedLine } from '@/components/DashedLine';
import { Text, MAX_FONT_SCALE } from '@/components/Text';
import { theme } from '@/constants/theme';
import { compactMoney } from '@/lib/compactMoney';
import { longMonth, weekdayDayMonth } from '@/lib/dateLabels';
import { formatMoney } from '@/lib/money';
import type { SpendBar } from './spendChart';

import { themedStyles } from '@/theme/themedStyles';
import { withPressed } from '@/lib/pressed';

/** How tall a capsule is. */
const TRACK = 64;
/** Height kept over the capsules for their amounts. */
const AMOUNT_ROOM = 22;
/** The amount stops growing here, so one over the last column stays on one line and inside the sheet. */
const AMOUNT_FONT_SCALE = 1.3;

/**
 * One capsule per period (a day in Week, a calendar week in Month), as full as what it spent, with its amount in short
 * above it. Today's is in the logo's coral; a picked one takes that colour and shows its exact amount, which needs the
 * room of the others'. Tapping calls `onPressDay` (no fetching/filtering here); bar counts stay small (7 / ~5): no dense
 * mode.
 */
export function SpendBarChart({
  bars,
  onPressDay,
  selectedKey = null,
  dates = false,
  averageMinor = null,
}: {
  bars: SpendBar[];
  onPressDay: (key: string) => void;
  /** The tapped bar: it shows its exact amount. */
  selectedKey?: string | null;
  /** A week of days: the date sits under each weekday. */
  dates?: boolean;
  /** The average spent a bar so far (a day, or a week in Month): a dashed line across the chart, named under it. */
  averageMinor?: number | null;
}) {
  const maxTotal = Math.max(1, ...bars.map((b) => b.totalMinor));
  // The day labels have fixed line heights; they grow with the text size so a larger font is not clipped,
  // and the row grows by the same amount so the bars keep their room.
  const { fontScale } = useWindowDimensions();
  const k = Math.min(MAX_FONT_SCALE, Math.max(1, fontScale));
  const labelLine = Math.ceil(15 * k);
  const labelBox = { lineHeight: labelLine, minHeight: labelLine };
  const dateLine = dates ? Math.ceil(19 * k) : 0;
  const amountRoom = Math.ceil(AMOUNT_ROOM * Math.min(k, AMOUNT_FONT_SCALE));
  // The picked day's amount, the capsule, then the weekday and the date with their gap.
  const rowHeight = amountRoom + TRACK + 6 + labelLine + dateLine;
  const picked = bars.find((b) => !b.state && b.key === selectedKey);
  const showAverage = averageMinor != null && averageMinor > 0 && averageMinor <= maxTotal;

  return (
    <View>
      <View style={[styles.row, { height: rowHeight }]}>
        {bars.map((bar) => {
          if (bar.state) {
            // A day of the neighbouring month, or a day or week not here yet: an empty capsule, never tappable.
            return (
              <View
                key={bar.key}
                style={[styles.col, styles.away]}
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
              >
                <Capsule share={0} height={TRACK} />
                <Text style={[styles.label, labelBox]}>{bar.label}</Text>
                {dates && (
                  <Text style={[styles.dateNum, { lineHeight: dateLine }]}>
                    {Number(bar.key.slice(8, 10))}
                  </Text>
                )}
              </View>
            );
          }
          const selected = bar === picked;
          const on = picked ? selected : bar.isCurrent;
          return (
            <Pressable
              key={bar.key}
              onPress={() => onPressDay(bar.key)}
              style={withPressed(styles.col)}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={`${dates ? weekdayDayMonth(bar.key) : `${bar.label} ${longMonth(bar.key)}`}, ${bar.totalMinor > 0 ? `spent ${formatMoney(bar.totalMinor)}` : 'nothing spent'}`}
            >
              {(selected || (!picked && bar.totalMinor > 0)) && (
                // An exact one is wider than its column, so it is centred over the capsule by its own box. The bar reads it out.
                <View
                  style={[styles.amountBox, { bottom: rowHeight - amountRoom }]}
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                >
                  <Text
                    style={[styles.amount, on && styles.labelOn]}
                    numberOfLines={1}
                    maxFontSizeMultiplier={AMOUNT_FONT_SCALE}
                  >
                    {selected ? formatMoney(bar.totalMinor) : compactMoney(bar.totalMinor)}
                  </Text>
                </View>
              )}
              <Capsule share={Math.max(0, bar.totalMinor) / maxTotal} height={TRACK} on={on} />
              <Text style={[styles.label, labelBox, on && styles.labelOn]}>{bar.label}</Text>
              {dates && (
                <Text style={[styles.dateNum, { lineHeight: dateLine }, on && styles.labelOn]}>
                  {Number(bar.key.slice(8, 10))}
                </Text>
              )}
            </Pressable>
          );
        })}
        {showAverage && (
          <View
            testID="bars-average"
            pointerEvents="none"
            style={[
              styles.average,
              { top: amountRoom + TRACK - capsuleFill(averageMinor / maxTotal, TRACK) - DASHED_LINE / 2 },
            ]}
          >
            <DashedLine />
          </View>
        )}
      </View>
      {showAverage && (
        <View style={styles.key}>
          <DashedKey>{`Average ${formatMoney(averageMinor)} ${dates ? 'a day' : 'a week'}`}</DashedKey>
        </View>
      )}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'flex-end' },
    col: { flex: 1, minWidth: 0, height: '100%', alignItems: 'center', justifyContent: 'flex-end' },
    away: { opacity: 0.55 },
    label: {
      fontFamily: theme.font.body,
      fontSize: 11,
      color: theme.colors.textSecondary,
      marginTop: 6,
    },
    dateNum: {
      textAlign: 'center',
      fontFamily: theme.font.body,
      fontSize: 11,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textMuted,
    },
    labelOn: { fontFamily: theme.font.bodyBold, color: theme.colors.textPrimary },
    amountBox: { position: 'absolute', left: -36, right: -36, alignItems: 'center' },
    amount: {
      fontFamily: theme.font.body,
      fontSize: 11,
      lineHeight: 18,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textSecondary,
    },
    average: { position: 'absolute', left: 0, right: 0, height: DASHED_LINE },
    key: { marginTop: 10, alignItems: 'center' },
  })
);
