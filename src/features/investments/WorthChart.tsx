import { memo, useId, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { ListCard } from '@/components/SummaryCard';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { dayMonthYear } from '@/lib/dateLabels';
import { daysBetween } from '@/lib/investment';
import { smoothPath } from '@/lib/smoothPath';
import { formatMaskableMoney } from '@/lib/money';
import type { SeriesPoint } from '@/lib/portfolio';
import { getScheme } from '@/theme/scheme';
import { themedStyles } from '@/theme/themedStyles';

const HEIGHT = 64;
const TOP = 10;
const BOTTOM = 8;
/** Room for the last point's halo. */
const EDGE = 7;

/**
 * Worth against money put in, one point per value update: the solid line is worth, the dotted one what went in. With
 * hidden amounts only the shape shows. Nothing is drawn until there are two days to join.
 */
export const WorthChart = memo(function WorthChart({
  points,
  color,
  currency,
  masked,
  bare,
}: {
  points: SeriesPoint[];
  color: string;
  currency: string;
  masked: boolean;
  /** Without its own card and heading, inside the page's first card. */
  bare?: boolean;
}) {
  const [width, setWidth] = useState(0);
  const wash = useId().replace(/[^a-zA-Z0-9]/g, '');
  if (points.length < 2) return null;
  const first = points[0].date;
  const last = points[points.length - 1];
  const span = Math.max(1, daysBetween(first, last.date));
  const all = points.flatMap((p) => [p.valueMinor, p.putInMinor]);
  const hi = Math.max(...all);
  const low = Math.min(...all);
  const lo = Math.max(0, low - (hi - low) * 0.12);
  const x = (date: string) => ((width - EDGE) * daysBetween(first, date)) / span;
  const y = (minor: number) => TOP + (HEIGHT - TOP - BOTTOM) * (1 - (minor - lo) / Math.max(1, hi - lo));
  const line = (pick: (p: SeriesPoint) => number) =>
    smoothPath(points.map((p) => ({ x: x(p.date), y: y(pick(p)) })));
  const worth = line((p) => p.valueMinor);
  const money = (minor: number) => formatMaskableMoney(minor, { currency, masked });
  const Frame = bare ? View : ListCard;
  return (
    <Frame style={bare ? styles.bare : styles.card}>
      <View style={styles.head}>
        <Text style={styles.title}>Worth since {dayMonthYear(first)}</Text>
        <View style={styles.key}>
          {[0, 1, 2, 3].map((dot) => (
            <View key={dot} style={styles.dot} />
          ))}
          <Text style={[styles.small, styles.keyText]}>Put in</Text>
        </View>
      </View>
      <View
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        style={{ height: HEIGHT }}
        accessible
        accessibilityRole="image"
        accessibilityLabel={`Worth ${money(last.valueMinor)}, put in ${money(last.putInMinor)}, from ${dayMonthYear(first)} to ${dayMonthYear(last.date)}`}
      >
        {width > 0 && (
          <Svg width={width} height={HEIGHT}>
            <Defs>
              <LinearGradient id={wash} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={color} stopOpacity={getScheme() === 'dark' ? 0.3 : 0.18} />
                <Stop offset="1" stopColor={color} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Path d={`${worth}V${HEIGHT}H0Z`} fill={`url(#${wash})`} />
            <Path
              d={line((p) => p.putInMinor)}
              fill="none"
              stroke={theme.colors.textMuted}
              strokeWidth={1.8}
              strokeDasharray="0.1 5"
              strokeLinecap="round"
            />
            <Path d={worth} fill="none" stroke={color} strokeWidth={2.8} strokeLinecap="round" />
            <Circle cx={x(last.date)} cy={y(last.valueMinor)} r={8} fill={color} fillOpacity={0.2} />
            <Circle
              cx={x(last.date)}
              cy={y(last.valueMinor)}
              r={5}
              fill={color}
              stroke={theme.colors.surface}
              strokeWidth={2}
            />
          </Svg>
        )}
      </View>
    </Frame>
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    card: {
      marginTop: 8,
      borderRadius: 14,
      paddingHorizontal: 12,
      paddingTop: 11,
      paddingBottom: 10,
      gap: 2,
    },
    bare: { marginTop: 8, gap: 2 },
    head: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 },
    title: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.textSecondary },
    key: { flexDirection: 'row', alignItems: 'center', gap: 3 },
    dot: { width: 2, height: 2, borderRadius: 1, backgroundColor: theme.colors.textMuted },
    small: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textSecondary },
    keyText: { marginLeft: 3 },
  })
);
