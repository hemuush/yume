import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { GrowFill } from '@/components/GrowFill';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';
import { RowFill } from './RowFill';

/** How tall the mark for today stands: on a row's own bar, and on the one under a screen's figure. */
const MARK = { row: 12, figure: 16 } as const;
const LINE = { row: 6, figure: 8 } as const;

/**
 * Progress as a round-ended bar: the whole bar is the limit or target, the solid part is what is used or saved, and a
 * thin coral tick is where an even pace would be today. Decorative: the words beside it say the same. `end` puts the
 * share itself ("33% repaid") at the bar's end, so rows keep the same lines however long their other words are.
 */
export function ProgressRule({
  animKey,
  pct,
  index,
  color = theme.colors.data,
  today,
  size = 'row',
  end,
  style,
}: {
  animKey: string;
  /** 0-100. */
  pct: number;
  /** Its place in a list whose rows fill one after another as the page opens; left out, it is simply at its value. */
  index?: number;
  color?: string;
  /** Where today is, 0-100. */
  today?: number;
  size?: keyof typeof MARK;
  /** Words after the bar, on its line. Not read out on their own: the row they belong to says them. */
  end?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const height = MARK[size];
  const line = LINE[size];
  const fill = [{ height: line, borderRadius: line / 2 }, { backgroundColor: color }];
  const bar = (
    <View
      style={[styles.rail, { height: line, borderRadius: line / 2 }, end ? styles.beside : style]}
      pointerEvents="none"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View style={[styles.clip, { borderRadius: line / 2 }]}>
        {index === undefined ? (
          <GrowFill animKey={animKey} pct={pct} style={fill} />
        ) : (
          <RowFill animKey={animKey} pct={pct} index={index} style={fill} />
        )}
      </View>
      {today != null && (
        <View
          style={[
            styles.today,
            { height, top: (line - height) / 2, left: `${Math.min(100, Math.max(0, today))}%` },
          ]}
        />
      )}
    </View>
  );
  if (!end) return bar;
  return (
    <View style={[styles.withEnd, style]}>
      {bar}
      <Text style={styles.end} accessible={false} importantForAccessibility="no">
        {end}
      </Text>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    rail: { backgroundColor: theme.colors.track },
    withEnd: { flexDirection: 'row', alignItems: 'center', columnGap: 10 },
    beside: { flex: 1 },
    end: {
      fontFamily: theme.font.body,
      fontSize: 11,
      lineHeight: 16,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textSecondary,
    },
    // The fill slides in under this, so both ends stay round while it grows.
    clip: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
    today: {
      position: 'absolute',
      width: 2,
      marginLeft: -1,
      borderRadius: 1,
      backgroundColor: theme.colors.today,
    },
  })
);
