import { ChartTouch } from './ChartTouch';
import { softTint } from '@/components/softTint';
import { useState } from 'react';
import { View, Pressable } from 'react-native';
import Svg, {
  Defs,
  LinearGradient,
  Stop,
  Circle,
  Line,
  Polygon,
  Polyline,
  Rect,
  Text as SvgText,
} from 'react-native-svg';
import { Text } from '@/components/Text';
import { ModalSheet } from '@/components/ModalSheet';
import type { NetWorthPoint, TrendPoint } from '@/db/reports';
import { formatMoney, formatMoneyDisplay } from '@/lib/money';
import { roundedMinor } from '@/lib/round';
import Feather from '@expo/vector-icons/Feather';
import { theme } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { styles } from './reports.styles';
import { withPressed } from '@/lib/pressed';
import { toLocalIsoDate } from '@/lib/date';
import { compactMoney } from '@/lib/compactMoney';
import { CategoryIcon } from '@/components/CategoryIcon';
import { Amount } from '@/components/Amount';

/** A trend needs at least this many points to be worth drawing. */
export const MIN_TREND_POINTS = 3;
const H = 146;
const PLOT_TOP = 14;
const PLOT_BOTTOM = 110;
const LABEL_Y = 138;
const PAD_X = 14;
const BAR_WIDTH = 28;
/** Room above the tallest bar for its amount. */
const BAR_TOP = 24;
/** A month's largest categories, named under the spending bars. */
export interface MonthCategory {
  categoryId: string;
  name: string;
  color: string;
  icon: string;
  totalMinor: number;
}

type Kind = 'spend' | 'netWorth';

const partialProjection = (v: number | null) => (v == null ? -Infinity : v);

/** One run of the chart's line. */
function TrendLine({ coords, color }: { coords: { x: number; y: number }[]; color: string }) {
  return (
    <Polyline
      points={coords.map((c) => `${c.x},${c.y}`).join(' ')}
      fill="none"
      stroke={color}
      strokeOpacity={0.75}
      strokeWidth={2.2}
      strokeLinejoin="round"
      strokeLinecap="round"
    />
  );
}

/**
 * The Trends chart: spending as monthly bars against a dashed average (Reports' headline baseline), with the picked
 * month's largest categories, or net worth's path. Touch/drag picks a month; one off-screen can offer `monthLink` to move Reports to it.
 */
export function TrendChart({
  trend,
  baseline,
  netWorthTrend,
  monthLink,
  fixedKind,
  projectedMinor = null,
  monthTop,
  onOpenCategory,
}: {
  trend: TrendPoint[];
  baseline: number | null;
  netWorthTrend: NetWorthPoint[];
  /** Which series this card draws; it falls back to the other when this one has too few points. */
  fixedKind: Kind;
  /** Where the month still going ends at its pace so far (spending only): a dashed step above its point. */
  projectedMinor?: number | null;
  /** The picked month's largest categories (spending only). */
  monthTop?: (index: number) => MonthCategory[];
  onOpenCategory?: (categoryId: string) => void;
  /** For the picked point (its index and the point count): the month it stands for and how to open it; null if it can't be. */
  monthLink?: (index: number, count: number) => { name: string; open: () => void } | null;
}) {
  const hasSpend = trend.length >= MIN_TREND_POINTS && trend.some((p) => p.recorded !== false);
  const hasNw = netWorthTrend.length >= MIN_TREND_POINTS && netWorthTrend.some((p) => p.recorded !== false);
  const [width, setWidth] = useState(0);
  const [sel, setSel] = useState<number | null>(null);
  const [how, setHow] = useState(false);
  if (!hasSpend && !hasNw) return null;
  const showing: Kind =
    fixedKind === 'spend' && !hasSpend
      ? 'netWorth'
      : fixedKind === 'netWorth' && !hasNw
        ? 'spend'
        : fixedKind;

  const points =
    showing === 'spend'
      ? trend.map((t) => ({
          label: t.label,
          value: t.totalMinor,
          available: t.recorded !== false,
          month: t.month,
        }))
      : netWorthTrend.map((t) => ({
          label: t.label,
          value: t.netWorthMinor,
          available: t.recorded !== false,
          month: t.month,
        }));
  const accent =
    showing === 'netWorth' ? theme.colors.collection.investments : theme.colors.collection.budgets;
  const color = showing === 'netWorth' ? theme.colors.accentInk : theme.colors.link;
  const avg = showing === 'spend' ? baseline : null;
  const projected =
    showing === 'spend' && projectedMinor != null && projectedMinor > 0 ? projectedMinor : null;

  const bars = showing === 'spend';
  const values = points.filter((p) => p.available).map((p) => p.value);
  // Bars stand on zero; net worth's line uses the room between its own lowest and highest.
  const lo = bars ? 0 : Math.min(...values);
  const hi = Math.max(...values, avg ?? -Infinity, partialProjection(projected));
  const pad = bars ? 0 : (hi - lo) * 0.12 || Math.abs(hi) * 0.1 || 1;
  const top = bars ? BAR_TOP : PLOT_TOP;
  const span = hi - lo + 2 * pad || 1;
  const y = (v: number) => PLOT_BOTTOM - ((v - (lo - pad)) / span) * (PLOT_BOTTOM - top);
  const x = (i: number) => PAD_X + (i * (width - 2 * PAD_X)) / Math.max(1, points.length - 1);
  const lastI = points.findLastIndex((p) => p.available);
  // The last point is a month still going: drawn dashed and hollow, and read as "so far".
  const partial =
    showing === 'spend' && lastI >= 1 && points[lastI].month === toLocalIsoDate(new Date()).slice(0, 7);
  const labelStep = Math.ceil(40 / Math.max(1, x(1) - x(0)));
  const selI = sel != null && points[sel]?.available ? sel : lastI;
  const solidSegments: { x: number; y: number }[][] = [];
  points.forEach((p, i) => {
    if (!p.available || (partial && i === lastI)) return;
    if (i === 0 || !points[i - 1].available) solidSegments.push([]);
    solidSegments[solidSegments.length - 1].push({ x: x(i), y: y(p.value) });
  });

  const pickAt = (locationX: number) => {
    if (width <= 2 * PAD_X) return;
    const i = Math.round(((locationX - PAD_X) / (width - 2 * PAD_X)) * (points.length - 1));
    const next = Math.max(0, Math.min(points.length - 1, i));
    if (!points[next].available) return;
    if (next === selI) return;
    haptics.tap();
    setSel(next);
  };

  const pointRead = (() => {
    const p = points[selI];
    const money = formatMoneyDisplay(roundedMinor(p.value));
    if (showing === 'spend') {
      if (avg == null || avg <= 0) return `${p.label}: ${money}`;
      const pct = Math.round((Math.abs(p.value - avg) / avg) * 100);
      if (pct === 0) return `${p.label}: ${money} · near your usual`;
      return `${p.label}: ${money} · ${pct}% ${p.value >= avg ? 'above' : 'below'} your usual`;
    }
    const before = selI > 0 ? points[selI - 1] : null;
    if (!before?.available) return `${p.label}: ${money} net worth`;
    const diff = roundedMinor(p.value - before.value);
    return `${p.label}: ${money} net worth · ${diff >= 0 ? 'up' : 'down'} ${formatMoney(Math.abs(diff))} on ${before.label}`;
  })();
  const link = monthLink ? monthLink(selI, points.length) : null;
  const categories = bars ? (monthTop?.(selI) ?? []) : [];
  const spacing = x(1) - x(0);
  const barWidth = Math.max(4, Math.min(BAR_WIDTH, spacing * 0.64));
  // Amounts over every bar only while they have room beside each other.
  const valueEverywhere = spacing >= 40;
  const read = `${pointRead}${partial && selI === lastI ? ' · so far' : ''}`;

  return (
    <View style={styles.trendCard}>
      {(avg != null || (partial && projected != null)) && (
        <View style={styles.trendHead}>
          {avg != null && (
            <Text style={styles.trendRead}>{'┄ Average ' + formatMoneyDisplay(roundedMinor(avg))}</Text>
          )}
          {partial && projected != null && (
            <Text style={styles.trendRead}>
              {'┆ Projected ' + formatMoneyDisplay(roundedMinor(projected))}
            </Text>
          )}
        </View>
      )}
      <ChartTouch
        onPick={pickAt}
        testID="trend-touch"
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        style={{ height: H }}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={`${points[selI].label}: ${formatMoneyDisplay(roundedMinor(points[selI].value))}. Swipe to change month`}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => {
          const step = e.nativeEvent.actionName === 'increment' ? 1 : -1;
          let next = selI + step;
          while (next >= 0 && next < points.length && !points[next].available) next += step;
          if (next >= 0 && next < points.length) setSel(next);
        }}
      >
        {width > 0 && (
          <Svg width={width} height={H} pointerEvents="none">
            <Defs>
              <LinearGradient id="historyArea" x1="0" y1="0" x2="0" y2="100%">
                <Stop offset="0" stopColor={accent} stopOpacity={0.35} />
                <Stop offset="1" stopColor={accent} stopOpacity={0.025} />
              </LinearGradient>
            </Defs>
            {bars ? (
              <>
                {points.map((p, i) => {
                  if (!p.available) return null;
                  const on = i === selI;
                  const height = Math.max(p.value > 0 ? 3 : 2, PLOT_BOTTOM - y(p.value));
                  return (
                    <Rect
                      key={`b-${i}`}
                      x={x(i) - barWidth / 2}
                      y={PLOT_BOTTOM - height}
                      width={barWidth}
                      height={height}
                      rx={6}
                      fill={color}
                      fillOpacity={on ? 1 : 0.45}
                    />
                  );
                })}
                {partial && projected != null && projected > points[lastI].value && (
                  <Rect
                    x={x(lastI) - barWidth / 2}
                    y={y(projected)}
                    width={barWidth}
                    height={y(points[lastI].value) - y(projected)}
                    rx={6}
                    fill="none"
                    stroke={color}
                    strokeWidth={1.2}
                    strokeDasharray="3 3"
                  />
                )}
                {avg != null && (
                  <Line
                    x1={PAD_X}
                    x2={width - PAD_X}
                    y1={y(avg)}
                    y2={y(avg)}
                    stroke={theme.colors.textMuted}
                    strokeDasharray="4 4"
                    strokeWidth={1.2}
                  />
                )}
                {points.map((p, i) => {
                  if (!p.available || (!valueEverywhere && i !== selI)) return null;
                  const at =
                    partial && i === lastI && projected != null ? Math.max(p.value, projected) : p.value;
                  const amount = compactMoney(roundedMinor(p.value));
                  const center = Math.max(18, Math.min(width - 18, x(i)));
                  return [
                    // The card's own colour behind the amount, so the average line never strikes it through.
                    <Rect
                      key={`g-${i}`}
                      x={center - amount.length * 3.5}
                      y={y(at) - 16}
                      width={amount.length * 7}
                      height={13}
                      fill={theme.colors.home.surface}
                    />,
                    <SvgText
                      key={`v-${i}`}
                      x={center}
                      y={y(at) - 6}
                      textAnchor="middle"
                      fontFamily={i === selI ? theme.font.bodyBold : theme.font.body}
                      fontSize={11}
                      fill={i === selI ? theme.colors.textPrimary : theme.colors.textSecondary}
                    >
                      {amount}
                    </SvgText>,
                  ];
                })}
              </>
            ) : (
              <>
                {/* A faint area of the theme colour under the line gives the chart weight. */}
                {solidSegments.map(
                  (coords, i) =>
                    coords.length > 1 && (
                      <Polygon
                        key={`area-${i}`}
                        points={`${coords[0].x},${PLOT_BOTTOM} ${coords.map((c) => `${c.x},${c.y}`).join(' ')} ${coords[coords.length - 1].x},${PLOT_BOTTOM}`}
                        fill="url(#historyArea)"
                      />
                    )
                )}
                {solidSegments.map((coords, i) => (
                  <TrendLine key={i} coords={coords} color={color} />
                ))}
                {partial && points[lastI - 1].available && (
                  <Line
                    x1={x(lastI - 1)}
                    y1={y(points[lastI - 1].value)}
                    x2={x(lastI)}
                    y2={y(points[lastI].value)}
                    stroke={color}
                    strokeOpacity={0.75}
                    strokeWidth={2.2}
                    strokeDasharray="3 5"
                    strokeLinecap="round"
                  />
                )}
                <Circle cx={x(selI)} cy={y(points[selI].value)} r={11} fill={color} fillOpacity={0.13} />
                <Line
                  x1={x(selI)}
                  x2={x(selI)}
                  y1={PLOT_TOP - 6}
                  y2={PLOT_BOTTOM + 4}
                  stroke={color}
                  strokeDasharray="3 3"
                  strokeOpacity={0.6}
                  strokeWidth={1}
                />
                {points.map((p, i) => {
                  if (!p.available) return null;
                  const last = i === lastI;
                  const on = i === selI;
                  const hollow = last && partial && !on;
                  const filled = (last && !hollow) || on;
                  return (
                    <Circle
                      key={`d-${i}`}
                      cx={x(i)}
                      cy={y(p.value)}
                      r={on ? 6 : last ? 5 : 3}
                      fill={
                        filled
                          ? color
                          : avg != null && p.value > avg && !last
                            ? theme.colors.slice.spent
                            : theme.colors.surface
                      }
                      stroke={on ? theme.colors.surface : color}
                      strokeWidth={on ? 2 : filled ? 0 : 1.5}
                    />
                  );
                })}
              </>
            )}
            {points.map((p, i) => {
              const last = i === selI;
              if (!last && (i % labelStep !== 0 || Math.abs(x(i) - x(selI)) < 38)) return null;
              return (
                <SvgText
                  key={`l-${i}`}
                  x={Math.max(20, Math.min(width - 20, x(i)))}
                  y={LABEL_Y}
                  textAnchor="middle"
                  fontFamily={last ? theme.font.bodyBold : theme.font.body}
                  fontSize={12}
                  fill={last ? theme.colors.textPrimary : theme.colors.textMuted}
                >
                  {p.label}
                </SvgText>
              );
            })}
          </Svg>
        )}
      </ChartTouch>
      <View style={[styles.trendReadTray, { backgroundColor: softTint(accent, 0.16) }]}>
        <Text style={[styles.trendRead, { flex: 1 }]}>{read}</Text>
        <Pressable
          onPress={() => setHow(true)}
          style={withPressed({ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' })}
          accessibilityRole="button"
          accessibilityLabel="How to read this chart"
        >
          <Feather name="info" size={18} color={theme.colors.link} />
        </Pressable>
      </View>
      {categories.map((c) => (
        <Pressable
          key={c.categoryId}
          onPress={() => onOpenCategory?.(c.categoryId)}
          style={withPressed(styles.monthRow)}
          accessibilityRole="button"
          accessibilityLabel={`${c.name}, ${formatMoney(roundedMinor(c.totalMinor))} in ${points[selI].label}. Open`}
        >
          <CategoryIcon name={c.icon} color={c.color} size={14} square={28} round />
          <Text style={styles.monthName} numberOfLines={2}>
            {c.name}
          </Text>
          <Amount minor={roundedMinor(c.totalMinor)} style={styles.monthAmount} />
        </Pressable>
      ))}
      {link && (
        <Pressable
          onPress={link.open}
          hitSlop={8}
          style={withPressed(styles.trendLink)}
          accessibilityRole="link"
        >
          <Text style={styles.trendLinkText}>Open {link.name} ›</Text>
        </Pressable>
      )}
      <ModalSheet visible={how} onClose={() => setHow(false)} title="How to read this chart">
        <Text style={styles.trendRead}>
          Scale: {formatMoneyDisplay(roundedMinor(lo))} to {formatMoneyDisplay(roundedMinor(hi))}.
        </Text>
        <Text style={styles.trendRead}>
          {showing === 'netWorth'
            ? 'Net worth across your accounts. '
            : avg != null
              ? 'The dashed horizontal line is the average of your recorded months. '
              : 'More finished months are needed for an average. '}
          {partial
            ? bars
              ? 'A dashed outline is where this month is heading at its pace. '
              : 'The dashed segment is the current month so far. '
            : ''}
          {points.some((p) => !p.available) ? 'Gaps are before tracking or in the future.' : ''}
        </Text>
      </ModalSheet>
    </View>
  );
}
