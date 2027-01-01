import { StyleSheet, View } from 'react-native';
import Svg, { Line } from 'react-native-svg';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';
import { Text } from './Text';

/** How thick the dashed line across a chart is. */
export const DASHED_LINE = 1.5;

/** The dashed line across a chart (an average, a goal), as wide as what holds it. */
export function DashedLine() {
  return (
    <Svg width="100%" height={DASHED_LINE}>
      <Line
        x1="0"
        y1={DASHED_LINE / 2}
        x2="100%"
        y2={DASHED_LINE / 2}
        stroke={theme.colors.textMuted}
        strokeWidth={DASHED_LINE}
        strokeDasharray="3 4"
      />
    </Svg>
  );
}

/** What the line across a chart stands for: a short piece of it, then its name ("Average ₹870 a day"). */
export function DashedKey({ children }: { children: string }) {
  return (
    <View style={styles.key}>
      <View style={styles.swatch} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <DashedLine />
      </View>
      <Text style={styles.text}>{children}</Text>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    key: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', columnGap: 6 },
    swatch: { width: 17, height: DASHED_LINE },
    text: {
      flexShrink: 1,
      fontFamily: theme.font.body,
      fontSize: 11,
      lineHeight: 15,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textSecondary,
    },
  })
);
