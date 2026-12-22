import { dayMonth } from '@/lib/dateLabels';
import { roundedMinor } from '@/lib/round';
import { memo, useMemo, useRef, useState } from 'react';
import { ScaleButton } from '@/components/ScaleButton';
import Feather from '@expo/vector-icons/Feather';
import { ChartTouch } from './ChartTouch';
import { View, StyleSheet } from 'react-native';
import Svg, { Path, Circle, Line, Defs, LinearGradient, Stop } from 'react-native-svg';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';
import { formatMoneyDisplay } from '@/lib/money';
import { addDaysToIsoDate, parseLocalIsoDate } from '@/lib/date';
import { rangeDays } from '@/lib/period';
import type { DailyExpensePoint } from '@/db/reports';
import type { DateRange } from '@/types';

export type SpendSeries = { current: DailyExpensePoint[]; previous: DailyExpensePoint[] | null };

const MAX_POINTS = 120;

// Sample long windows at bucket ends, retaining every transaction and the exact final total.
export function running(points: DailyExpensePoint[], range: DateRange, today: string) {
  const days = rangeDays(range);
  const step = Math.max(1, Math.ceil(days / MAX_POINTS));
  const sorted = points
    .filter((p) => p.date >= range.start && p.date <= range.end)
    .sort((a, b) => a.date.localeCompare(b.date));
  let sum = 0,
    index = 0;
  const rows = [];
  for (let d = 0; d < days; d += step) {
    const end = addDaysToIsoDate(range.start, Math.min(days, d + step) - 1);
    const date =
      end > today && today >= range.start && (!sorted.length || sorted[sorted.length - 1].date <= today)
        ? today
        : end;
    while (index < sorted.length && sorted[index].date <= date) sum += sorted[index++].totalMinor;
    rows.push({
      date,
      total: Math.max(0, sum),
      label: parseLocalIsoDate(date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }),
    });
    if (date >= today && index === sorted.length) break;
  }
  return rows;
}
const W = 300;
const monthName = (iso: string) => parseLocalIsoDate(iso).toLocaleDateString(undefined, { month: 'long' });
function plot(
  series: SpendSeries,
  range: DateRange,
  prior: DateRange,
  today: string,
  estimate: number | null
) {
  const now = running(series.current, range, today);
  const past = series.previous?.length ? running(series.previous, prior, today) : [];
  const values = [...now, ...past].map((r) => r.total);
  if (estimate != null) values.push(estimate);
  const min = Math.min(0, ...values),
    span = Math.max(1, Math.max(0, ...values) - min);
  // With an estimate the chart runs to the end of the period, not only to today.
  const points = estimate != null ? rangeDays(range) : Math.max(now.length, past.length);
  const x = (i: number) => 6 + (288 * i) / Math.max(1, points - 1);
  const y = (n: number) => 106 - (98 * (n - min)) / span;
  const line = (rows: typeof now) => rows.map((r, i) => (i ? 'L' : 'M') + x(i) + ' ' + y(r.total)).join(' ');
  return { daily: rangeDays(range) <= MAX_POINTS, now, past, x, y, current: line(now), previous: line(past) };
}

export const RunningSpend = memo(function RunningSpend({
  series,
  range,
  prior,
  today,
  onOpenDay,
  estimateMinor = null,
}: {
  series: SpendSeries;
  range: DateRange;
  prior: DateRange;
  today: string;
  onOpenDay?: (iso: string) => void;
  /** Where the running month is heading; drawn dashed from today to its last day. */
  estimateMinor?: number | null;
}) {
  const { daily, now, past, x, y, current, previous } = useMemo(
    () => plot(series, range, prior, today, estimateMinor),
    [series, range, prior, today, estimateMinor]
  );
  const [picked, pick] = useState<number | null>(null);
  const width = useRef(W);
  const last = now.length - 1;
  const i = Math.min(last, picked ?? last);
  const row = now[i];
  const move = (pos: number) =>
    pick(Math.max(0, Math.min(last, Math.round(((pos * W) / width.current - 6) / (x(1) - 6)))));
  const color = theme.colors.link;
  const label = row.label + ' · ' + formatMoneyDisplay(row.total);
  const end = Math.max(last, past.length - 1);
  const canOpen = daily && !!onOpenDay && row.date <= today;
  const estimate = daily ? estimateMinor : null;
  const ticks = Array.from(new Set([0, Math.floor(end / 2), end]));
  return (
    <>
      <View style={[s.head, { minHeight: 44 }]}>
        <View style={{ flexShrink: 1 }}>
          <Text style={s.label}>Running total</Text>
          <Text style={s.amount}>{formatMoneyDisplay(row.total)}</Text>
        </View>
        {canOpen ? (
          <ScaleButton
            accessibilityRole="button"
            accessibilityLabel={'Open transactions for ' + row.date}
            onPress={() => onOpenDay?.(row.date)}
            style={s.date}
          >
            <Feather name="calendar" size={15} color={color} />
            <Text style={s.dateLabel}>{row.label}</Text>
            <Feather name="chevron-right" size={14} color={color} />
          </ScaleButton>
        ) : (
          <Text style={s.label}>{row.label}</Text>
        )}
      </View>
      <ChartTouch
        onPick={move}
        style={{ height: 114 }}
        onLayout={(e) => {
          width.current = e.nativeEvent.layout.width || W;
        }}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Running spending total"
        accessibilityValue={{ min: 0, max: last, now: i, text: label }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) =>
          pick(Math.max(0, Math.min(last, i + (e.nativeEvent.actionName === 'increment' ? 1 : -1))))
        }
      >
        <View pointerEvents="none">
          <Svg width="100%" height={114} viewBox="0 0 300 114" preserveAspectRatio="none">
            <Defs>
              <LinearGradient id="runningShade" x1="0" y1="0" x2="0" y2="100%">
                <Stop offset="0" stopColor={color} stopOpacity={0.26} />
                <Stop offset="1" stopColor={color} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            {[8, 41, 74, 106].map((h) => (
              <Line key={h} x1={6} x2={294} y1={h} y2={h} stroke={theme.colors.home.edge} />
            ))}
            <Path
              d={current + ' L' + x(last) + ' ' + y(0) + ' L6 ' + y(0) + ' Z'}
              fill="url(#runningShade)"
            />
            {previous ? (
              <Path
                d={previous}
                stroke={theme.colors.textSecondary}
                strokeDasharray="3 5"
                strokeWidth={1.5}
                fill="none"
              />
            ) : null}
            <Path d={current} stroke={color} strokeWidth={2.6} strokeLinejoin="round" fill="none" />
            {estimate != null && (
              <Line
                x1={x(last)}
                y1={y(now[last].total)}
                x2={x(rangeDays(range) - 1)}
                y2={y(estimate)}
                stroke={color}
                strokeWidth={2.4}
                strokeDasharray="7 5"
              />
            )}
            <Line x1={x(i)} x2={x(i)} y1={y(row.total)} y2={106} stroke={color} strokeDasharray="3 3" />
            <Circle
              cx={x(i)}
              cy={y(row.total)}
              r={Math.min(9, x(i), W - x(i))}
              fill={color}
              fillOpacity={0.18}
            />
            <Circle
              cx={x(i)}
              cy={y(row.total)}
              r={4.5}
              fill={color}
              stroke={theme.colors.home.surface}
              strokeWidth={2}
            />
          </Svg>
        </View>
      </ChartTouch>
      {estimate != null ? (
        <View style={s.head}>
          <Text style={s.label}>{dayMonth(range.start)}</Text>
          <Text style={s.label}>{dayMonth(range.end)}</Text>
        </View>
      ) : (
        <View style={s.head}>
          {ticks.map((t) => (
            <Text key={t} style={s.label}>
              {now[t]?.label ??
                'Day ' + Math.min(rangeDays(prior), (t + 1) * Math.ceil(rangeDays(prior) / MAX_POINTS))}
            </Text>
          ))}
        </View>
      )}
      {estimate != null && picked == null ? (
        <Text style={[s.label, s.caption]}>
          {`Dotted: ${monthName(prior.start)} · Dashed: estimate ${formatMoneyDisplay(roundedMinor(estimate))}`}
        </Text>
      ) : (
        past.length > 0 && (
          <Text style={s.label}>
            ┄ Previous period
            {past[i] ? ' · ' + past[i].label + ' · ' + formatMoneyDisplay(past[i].total) : ''}
          </Text>
        )
      )}
    </>
  );
});
const s = themedStyles(() =>
  StyleSheet.create({
    head: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 5,
      marginVertical: 4,
    },
    label: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textSecondary },
    amount: {
      fontFamily: theme.font.bodyBold,
      fontSize: 21,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    date: {
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 10,
      backgroundColor: theme.colors.home.control,
      borderRadius: 14,
    },
    caption: { textAlign: 'center' },
    dateLabel: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.link },
  })
);
