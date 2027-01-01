import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { GrowFill } from '@/components/GrowFill';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';
import { RowFill } from './RowFill';

/** How tall the mark for today stands: on a row's own rule, and on the line under a screen's figure. */
const MARK = { row: 8, figure: 18 } as const;
const LINE = 2;

/**
 * Progress as a 2dp line: the whole rule is the limit or target, the solid part is what is used or saved, and a
 * thin coral tick is where an even pace would be today. Under a row it is also the divider. Decorative: the words
 * beside it say the same.
 */
export function ProgressRule({
  animKey,
  pct,
  index,
  color = theme.colors.data,
  today,
  size = 'row',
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
  style?: StyleProp<ViewStyle>;
}) {
  const height = MARK[size];
  const fill = [styles.fill, { backgroundColor: color }];
  return (
    <View
      style={[styles.rail, style]}
      pointerEvents="none"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {index === undefined ? (
        <GrowFill animKey={animKey} pct={pct} style={fill} />
      ) : (
        <RowFill animKey={animKey} pct={pct} index={index} style={fill} />
      )}
      {today != null && (
        <View
          style={[
            styles.today,
            { height, top: (LINE - height) / 2, left: `${Math.min(100, Math.max(0, today))}%` },
          ]}
        />
      )}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    rail: { height: LINE, backgroundColor: theme.colors.divider },
    fill: { height: LINE },
    today: { position: 'absolute', width: 2, marginLeft: -1, backgroundColor: theme.colors.today },
  })
);
