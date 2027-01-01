import { memo, useMemo, useState } from 'react';
import { ScaleButton } from '@/components/ScaleButton';
import Feather from '@expo/vector-icons/Feather';
import { ChartTouch } from './ChartTouch';
import { View, StyleSheet } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { DASHED_LINE, DashedKey } from '@/components/DashedLine';
import { tile } from '@/components/screenStyles';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';
import { formatMoneyDisplay } from '@/lib/money';
import { addDaysToIsoDate } from '@/lib/date';
import { dayMonth } from '@/lib/dateLabels';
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
      label: dayMonth(date),
    });
    if (date >= today && index === sorted.length) break;
  }
  return rows;
}
/** The chart's width until it has been measured. */
const W = 300;
const PAD = 8;
function plot(series: SpendSeries, range: DateRange, prior: DateRange, today: string, width: number) {
  const now = running(series.current, range, today);
  const past = series.previous?.length ? running(series.previous, prior, today) : [];
  const values = [...now, ...past].map((r) => r.total);
  const peak = Math.max(1, ...values);
  const x = (i: number) => PAD + ((width - 2 * PAD) * i) / Math.max(1, Math.max(now.length, past.length) - 1);
  const y = (n: number) => 106 - (96 * n) / peak;
  const line = (rows: typeof now) => rows.map((r, i) => (i ? 'L' : 'M') + x(i) + ' ' + y(r.total)).join(' ');
  return { daily: rangeDays(range) <= MAX_POINTS, now, past, x, y, current: line(now), previous: line(past) };
}

export const RunningSpend = memo(function RunningSpend({
  series,
  range,
  prior,
  today,
  onOpenDay,
}: {
  series: SpendSeries;
  range: DateRange;
  prior: DateRange;
  today: string;
  onOpenDay?: (iso: string) => void;
}) {
  // Drawn at its real width, so nothing on it is stretched.
  const [width, setWidth] = useState(W);
  const { daily, now, past, x, y, current, previous } = useMemo(
    () => plot(series, range, prior, today, width),
    [series, range, prior, today, width]
  );
  const [picked, pick] = useState<number | null>(null);
  const last = now.length - 1;
  const i = Math.min(last, picked ?? last);
  const row = now[i];
  const move = (pos: number) => pick(Math.max(0, Math.min(last, Math.round((pos - PAD) / (x(1) - PAD)))));
  // Set against the same day of the period before, where it has one.
  const then = past[i];
  const gap = then ? row.total - then.total : null;
  const color = theme.colors.link;
  const label = row.label + ' · ' + formatMoneyDisplay(row.total);
  const end = Math.max(last, past.length - 1);
  const canOpen = daily && !!onOpenDay && row.date <= today;
  const ticks = Array.from(new Set([0, Math.floor(end / 2), end]));
  return (
    <View style={s.tile}>
      <View style={[s.head, s.lead]}>
        <View style={{ flexShrink: 1 }}>
          <Text style={s.label}>Running total</Text>
          {/* The figure at the top of the page is this total; a touched day has its own. */}
          {picked !== null && <Text style={s.amount}>{formatMoneyDisplay(row.total)}</Text>}
        </View>
        {canOpen ? (
          <ScaleButton
            accessibilityRole="button"
            accessibilityLabel={'Open entries for ' + row.label}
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
      {picked !== null && then && gap != null && (
        <Text style={[s.gap, gap > 0 ? s.gapMore : gap < 0 && s.gapLess]}>
          {gap === 0
            ? `Same as by ${then.label}`
            : `${gap > 0 ? '↑' : '↓'} ${formatMoneyDisplay(Math.abs(gap))} ${gap > 0 ? 'more' : 'less'} than by ${then.label}`}
        </Text>
      )}
      <ChartTouch
        onPick={move}
        style={{ height: 114 }}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width || W)}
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
          <Svg width="100%" height={114} viewBox={`0 0 ${width} 114`} preserveAspectRatio="none">
            <Line x1={0} x2={width} y1={106} y2={106} stroke={theme.colors.borderSoft} />
            {previous ? (
              <Path
                d={previous}
                stroke={theme.colors.textMuted}
                strokeDasharray="3 4"
                strokeWidth={DASHED_LINE}
                strokeLinecap="round"
                fill="none"
              />
            ) : null}
            <Path
              d={current}
              stroke={theme.colors.data}
              strokeWidth={3}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            <Line
              x1={x(i)}
              x2={x(i)}
              y1={y(row.total)}
              y2={106}
              stroke={theme.colors.today}
              strokeDasharray="2 4"
            />
            <Circle
              cx={x(i)}
              cy={y(row.total)}
              r={6}
              fill={theme.colors.coral}
              stroke={theme.colors.surface}
              strokeWidth={2}
            />
          </Svg>
        </View>
      </ChartTouch>
      <View style={s.head}>
        {ticks.map((t) => (
          <Text key={t} style={s.label}>
            {now[t]?.label ??
              'Day ' + Math.min(rangeDays(prior), (t + 1) * Math.ceil(rangeDays(prior) / MAX_POINTS))}
          </Text>
        ))}
      </View>
      {past.length > 0 && (
        <DashedKey>
          {`Previous period${past[i] ? ' · ' + past[i].label + ' · ' + formatMoneyDisplay(past[i].total) : ''}`}
        </DashedKey>
      )}
    </View>
  );
});
const s = themedStyles(() =>
  StyleSheet.create({
    tile: { ...tile(), paddingBottom: 12 },
    head: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 5,
      marginVertical: 4,
    },
    lead: { minHeight: 44 },
    label: { fontFamily: theme.font.body, fontSize: 11, lineHeight: 16, color: theme.colors.textSecondary },
    amount: {
      fontFamily: theme.font.body,
      fontSize: 22,
      lineHeight: 28,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    gap: {
      alignSelf: 'flex-start',
      marginBottom: 4,
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      lineHeight: 19,
      color: theme.colors.textSecondary,
    },
    gapMore: { color: theme.colors.expenseText },
    gapLess: { color: theme.colors.incomeText },
    date: {
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    dateLabel: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.link },
  })
);
