import { useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';

/** How strong the light is at its middle, where the figure stands. */
export const SOFT_LIGHT_PEAK = 0.55;
/** How tall the light is behind what sits just under Reports' tabs, where the scroll starts and would cut a full one. */
export const REPORT_LIGHT = 130;

/**
 * The one soft light behind a screen's main figure. Put it inside the block that holds the figure, before the figure:
 * it is centred there and spills past its edges, and never takes a touch.
 */
export function SoftLight({
  size = 380,
  height = size * 0.9,
}: {
  size?: number;
  /** A flatter light, for a figure close under an edge that would cut the full one off in a straight line. */
  height?: number;
}) {
  const id = `light${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const colour = theme.colors.glow;
  return (
    <View
      style={styles.wrap}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={size} height={height}>
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={colour} stopOpacity={SOFT_LIGHT_PEAK} />
            <Stop offset="0.55" stopColor={colour} stopOpacity={0.22} />
            <Stop offset="1" stopColor={colour} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse cx={size / 2} cy={height / 2} rx={size / 2} ry={height / 2} fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    wrap: {
      position: 'absolute',
      top: 0,
      bottom: 0,
      left: 0,
      right: 0,
      alignItems: 'center',
      justifyContent: 'center',
    },
  })
);
