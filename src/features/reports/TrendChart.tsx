import { ChartTouch } from './ChartTouch';
import { REPORT_LIGHT, SoftLight } from '@/components/SoftLight';
import { useState } from 'react';
import { View, Pressable } from 'react-native';
import Svg, { Circle, G, Line, Polyline, Rect, Text as SvgText } from 'react-native-svg';
import { CAPSULE, capsuleFill } from '@/components/Capsule';
import { DashedKey } from '@/components/DashedLine';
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
import { longMonth } from '@/lib/dateLabels';
import { CategoryIcon } from '@/components/CategoryIcon';
import { Amount } from '@/components/Amount';

/** A trend needs at least this many points to be worth drawing. */
export const MIN_TREND_POINTS = 3;
const H = 146;
const PLOT_TOP = 14;
const PLOT_BOTTOM = 110;
const LABEL_Y = 138;
/** Room at both ends for half an amount over the first and the last bar. */
const PAD_X = 18;
/** Room above the bars for their amounts. */
const BAR_TOP = 24;
const TRACK = PLOT_BOTTOM - BAR_TOP;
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
      strokeWidth={3}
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
  const color = theme.colors.data;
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
  // A bar is as full as Home's capsules for the same share of the tallest.
  const y = (v: number) =>
    bars
      ? PLOT_BOTTOM - capsuleFill(v / Math.max(1, hi), TRACK)
      : PLOT_BOTTOM - ((v - (lo - pad)) / span) * (PLOT_BOTTOM - top);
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

  /** How the picked month compares: with your usual, or for net worth with the month before. */
  const versus = (() => {
    const p = points[selI];
    if (showing === 'spend') {
      if (avg == null || avg <= 0) return '';
      const pct = Math.round((Math.abs(p.value - avg) / avg) * 100);
      return pct === 0 ? 'near your usual' : `${pct}% ${p.value >= avg ? 'above' : 'below'} your usual`;
    }
    const before = selI > 0 ? points[selI - 1] : null;
    if (!before?.available) return '';
    const diff = roundedMinor(p.value - before.value);
    if (diff === 0) return `unchanged on ${before.label}`;
    return `${diff > 0 ? 'up' : 'down'} ${formatMoney(Math.abs(diff))} on ${before.label}`;
  })();
  const link = monthLink ? monthLink(selI, points.length) : null;
  const categories = bars ? (monthTop?.(selI) ?? []) : [];
  const spacing = x(1) - x(0);
  // Many months share the width: their bars keep a gap between them.
  const barWidth = Math.min(CAPSULE, spacing - 4);
  // Amounts over every bar only while they have room beside each other.
  const valueEverywhere = spacing >= 40;
  const read = [
    `${points[selI].label}: ${formatMoneyDisplay(roundedMinor(points[selI].value))}${bars ? '' : ' net worth'}`,
    versus,
    partial && selI === lastI ? 'so far' : '',
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <View style={styles.trendCard}>
      <View style={styles.trendReadTray}>
        <View accessible accessibilityLabel={read} testID="trend-read">
          <SoftLight height={REPORT_LIGHT} />
          <Text style={styles.trendLabel}>
            {points[selI].label}
            {partial && selI === lastI ? ' so far' : ''}
            {bars ? '' : ' · net worth'}
          </Text>
          <Text style={styles.trendFigure} numberOfLines={1} adjustsFontSizeToFit>
            {formatMoneyDisplay(roundedMinor(points[selI].value))}
          </Text>
          <Text style={styles.trendRead}>{versus || ' '}</Text>
        </View>
        <Pressable
          onPress={() => setHow(true)}
          style={withPressed(styles.trendInfo)}
          accessibilityRole="button"
          accessibilityLabel="How to read this chart"
        >
          <Feather name="info" size={18} color={theme.colors.textSecondary} />
        </Pressable>
      </View>
      <View style={styles.trendTile}>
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
              {bars ? (
                <>
                  {points.map((p, i) => {
                    const on = i === selI;
                    const fill = on ? theme.colors.coral : theme.colors.data;
                    const bar = { x: x(i) - barWidth / 2, width: barWidth, rx: barWidth / 2 };
                    return (
                      <G key={`b-${i}`}>
                        <Rect {...bar} y={BAR_TOP} height={TRACK} fill={theme.colors.track} />
                        {/* Where the month still going is heading: the same colour, paler, above what is spent so far. */}
                        {p.available &&
                          partial &&
                          i === lastI &&
                          projected != null &&
                          projected > p.value && (
                            <>
                              {/* On the tile’s own white, so the track’s blue does not muddy it. */}
                              <Rect
                                {...bar}
                                y={y(projected)}
                                height={PLOT_BOTTOM - y(projected)}
                                fill={theme.colors.surface}
                              />
                              <Rect
                                {...bar}
                                testID="projected"
                                y={y(projected)}
                                height={PLOT_BOTTOM - y(projected)}
                                fill={fill}
                                fillOpacity={0.45}
                              />
                            </>
                          )}
                        {p.available && p.value > 0 && (
                          <Rect {...bar} y={y(p.value)} height={PLOT_BOTTOM - y(p.value)} fill={fill} />
                        )}
                      </G>
                    );
                  })}
                  {avg != null && (
                    <Line
                      x1={PAD_X}
                      x2={width - PAD_X}
                      y1={y(avg)}
                      y2={y(avg)}
                      stroke={theme.colors.textMuted}
                      strokeDasharray="3 4"
                      strokeWidth={1.5}
                    />
                  )}
                  {points.map((p, i) => {
                    if (!p.available || (!valueEverywhere && i !== selI)) return null;
                    return (
                      <SvgText
                        key={`v-${i}`}
                        x={x(i)}
                        y={BAR_TOP - 8}
                        textAnchor="middle"
                        fontFamily={i === selI ? theme.font.bodyBold : theme.font.body}
                        fontSize={11}
                        fill={i === selI ? theme.colors.textPrimary : theme.colors.textSecondary}
                      >
                        {compactMoney(roundedMinor(p.value))}
                      </SvgText>
                    );
                  })}
                </>
              ) : (
                <>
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
                      strokeWidth={3}
                      strokeDasharray="3 6"
                      strokeLinecap="round"
                    />
                  )}
                  <Line
                    x1={x(selI)}
                    x2={x(selI)}
                    y1={PLOT_TOP - 6}
                    y2={PLOT_BOTTOM + 4}
                    stroke={theme.colors.borderSoft}
                    strokeWidth={1}
                  />
                  <Circle
                    cx={x(selI)}
                    cy={y(points[selI].value)}
                    r={6}
                    fill={theme.colors.coral}
                    stroke={theme.colors.surface}
                    strokeWidth={2}
                  />
                </>
              )}
              {points.map((p, i) => {
                const last = i === selI;
                if (!last && (i % labelStep !== 0 || Math.abs(x(i) - x(selI)) < 38)) return null;
                return (
                  <SvgText
                    key={`l-${i}`}
                    x={x(i)}
                    y={LABEL_Y}
                    textAnchor="middle"
                    fontFamily={last ? theme.font.bodyBold : theme.font.body}
                    fontSize={11}
                    fill={last ? theme.colors.textPrimary : theme.colors.textSecondary}
                  >
                    {p.label}
                  </SvgText>
                );
              })}
            </Svg>
          )}
        </ChartTouch>
        {(avg != null || (partial && projected != null)) && (
          <View style={styles.trendHead}>
            {avg != null && <DashedKey>{`Average ${formatMoneyDisplay(roundedMinor(avg))}`}</DashedKey>}
            {partial && projected != null && (
              <View style={styles.trendKey}>
                <View style={styles.projectedDot} />
                <Text style={styles.trendKeyText}>
                  Projected {formatMoneyDisplay(roundedMinor(projected))}
                </Text>
              </View>
            )}
          </View>
        )}
      </View>
      {categories.length > 0 && points[selI].month && (
        <Text style={styles.monthTitle} accessibilityRole="header">
          {longMonth(`${points[selI].month}-01`)}’s biggest
        </Text>
      )}
      {categories.length > 0 && (
        <View style={styles.tile}>
          {categories.map((c, i) => (
            <Pressable
              key={c.categoryId}
              onPress={() => onOpenCategory?.(c.categoryId)}
              style={withPressed(styles.monthRow)}
              accessibilityRole="button"
              accessibilityLabel={`${c.name}, ${formatMoney(roundedMinor(c.totalMinor))} in ${points[selI].label}. Open`}
            >
              {i > 0 && <View style={styles.rowRule} />}
              <CategoryIcon name={c.icon} color={c.color} />
              <Text style={styles.monthName} numberOfLines={2}>
                {c.name}
              </Text>
              <Amount minor={roundedMinor(c.totalMinor)} style={styles.monthAmount} />
            </Pressable>
          ))}
        </View>
      )}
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
        <Text style={styles.howText}>
          Scale: {formatMoneyDisplay(roundedMinor(lo))} to {formatMoneyDisplay(roundedMinor(hi))}.
        </Text>
        <Text style={styles.howText}>
          {showing === 'netWorth'
            ? 'Net worth across your accounts. '
            : avg != null
              ? 'The dashed horizontal line is the average of your recorded months. '
              : 'More finished months are needed for an average. '}
          {partial
            ? bars
              ? 'The paler part of this month’s bar is where it is heading at its pace. '
              : 'The dashed segment is the current month so far. '
            : ''}
          {points.some((p) => !p.available) ? 'Gaps are before tracking or in the future.' : ''}
        </Text>
      </ModalSheet>
    </View>
  );
}
