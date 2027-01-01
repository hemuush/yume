import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { chartColor } from '@/lib/categoryTone';
import { formatMoneyDisplay } from '@/lib/money';
import { useStacked } from '@/hooks/useStacked';
import { themedStyles } from '@/theme/themedStyles';
import type { Category } from '@/types';
import type { SpendSplit } from './spendSplit';

const STROKE = 14;
/** The gap seen between two arcs, beyond their round ends. */
const GAP = 3;

/** Beside the period's figure: a ring of where it went, in the categories' colours, round the daily average. */
export function SpendRing({
  split,
  categoriesById,
  picked,
  averageMinor,
}: {
  split: SpendSplit;
  categoriesById: ReadonlyMap<string, Category>;
  /** The one category the list is narrowed to; the other arcs rest. */
  picked: string | null;
  /** Per day; 0 leaves the middle empty. */
  averageMinor: number;
}) {
  const size = useStacked('early') ? 128 : 156;
  const radius = (size - STROKE) / 2;
  const around = 2 * Math.PI * radius;
  const narrowed = split.top.some((c) => c.id === picked);
  const parts = [
    ...split.top.map((c) => ({
      id: c.id,
      minor: c.minor,
      color: chartColor(categoriesById.get(c.id)?.color ?? ''),
    })),
    { id: 'rest', minor: split.restMinor, color: theme.colors.borderSoft },
  ].filter((p) => p.minor > 0);
  const total = parts.reduce((sum, p) => sum + p.minor, 0);
  let at = 0;
  return (
    <View style={[styles.ring, { width: size, height: size }]}>
      <Svg width={size} height={size} style={styles.arcs}>
        {parts.map((p) => {
          const length = (p.minor / total) * around;
          const from = at;
          at += length;
          // One category alone is a whole ring, with no gap to leave.
          const drawn = parts.length === 1 ? around : Math.max(1, length - STROKE - GAP);
          return (
            <Circle
              key={p.id}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={p.color}
              strokeWidth={STROKE}
              strokeLinecap="round"
              strokeDasharray={`${drawn} ${around}`}
              strokeDashoffset={-(from + STROKE / 2)}
              opacity={narrowed && p.id !== picked ? 0.3 : 1}
            />
          );
        })}
      </Svg>
      {averageMinor > 0 && (
        <View style={styles.middle}>
          <Text style={styles.average} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.15}>
            {formatMoneyDisplay(averageMinor)}
          </Text>
          <Text style={styles.unit} maxFontSizeMultiplier={1.15}>
            a day
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    ring: { alignItems: 'center', justifyContent: 'center' },
    // From twelve o'clock.
    arcs: { position: 'absolute', transform: [{ rotate: '-90deg' }] },
    middle: { alignItems: 'center', paddingHorizontal: STROKE + 6, alignSelf: 'stretch' },
    average: {
      fontFamily: theme.font.bodyBold,
      fontSize: 19,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textPrimary,
    },
    unit: { fontFamily: theme.font.body, fontSize: 11, color: theme.colors.textSecondary },
  })
);
