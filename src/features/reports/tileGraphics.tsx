import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';
import { addDaysToIsoDate } from '@/lib/date';
import type { DailyExpensePoint } from '@/db/reports';

const RING = 2 * Math.PI * 9;
const SPARK_DAYS = 7;

/** The share of income kept, as a small ring. It shows its value at once: nothing draws in from empty. */
export function Ring({ share }: { share: number }) {
  const part = Math.max(0, Math.min(1, share));
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24">
      <Circle cx={12} cy={12} r={9} fill="none" stroke={theme.colors.inkHairline} strokeWidth={4} />
      {part > 0 && (
        <Circle
          cx={12}
          cy={12}
          r={9}
          fill="none"
          stroke={theme.colors.slice.saved}
          strokeWidth={4}
          strokeLinecap="round"
          strokeDasharray={`${RING * part} ${RING}`}
          transform="rotate(-90 12 12)"
        />
      )}
    </Svg>
  );
}

/** The last week's spending as seven bars, the latest day marked. */
export function Spark({ points, end }: { points: DailyExpensePoint[]; end: string }) {
  const days = Array.from({ length: SPARK_DAYS }, (_, i) => addDaysToIsoDate(end, i - SPARK_DAYS + 1));
  const totals = days.map((day) =>
    Math.max(
      0,
      points.filter((p) => p.date === day).reduce((sum, p) => sum + p.totalMinor, 0)
    )
  );
  const most = Math.max(1, ...totals);
  return (
    <View style={s.spark}>
      {totals.map((total, i) => (
        <View
          key={days[i]}
          style={[
            s.sparkBar,
            { height: 3 + (19 * total) / most },
            i === SPARK_DAYS - 1 && { backgroundColor: theme.colors.link },
          ]}
        />
      ))}
    </View>
  );
}

export function Share({ part, color }: { part: number; color: string }) {
  return (
    <View style={s.share}>
      <View
        style={[s.shareFill, { width: `${Math.max(0, Math.min(1, part)) * 100}%`, backgroundColor: color }]}
      />
    </View>
  );
}

const s = themedStyles(() =>
  StyleSheet.create({
    spark: { flexDirection: 'row', alignItems: 'flex-end', gap: 2, height: 22 },
    sparkBar: { width: 4, borderRadius: 2, backgroundColor: theme.colors.slice.free },
    share: {
      width: 44,
      height: 6,
      borderRadius: 3,
      overflow: 'hidden',
      backgroundColor: theme.colors.inkHairline,
    },
    shareFill: { height: 6, borderRadius: 3 },
  })
);
