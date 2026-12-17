import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';
import { CONTENT_ENTER } from '@/lib/animation';
import { SuuIllustration } from './SuuIllustration';

// A small line drawing beside Suu. Keep the drawing out of the reading order.
const outlines = {
  ledger: 'M73 51V19h25v32l-4-3-4 3-4-3-4 3-4-3Z M79 27h13m-13 6h8m-8 6h13',
  plan: 'M70 31h31v20H70Z M70 31l25-9v9 M101 38H91v7h10 M95 41.5h1',
  grow: 'M85 50V36Q71 36 70 23Q85 23 85 36Q85 17 102 16Q102 33 85 34 M73 51Q85 43 97 51Z',
  wish: 'M85 15l5 11 12 2-9 9 2 12-10-6-11 6 3-12-9-9 12-2Z',
  chart: 'M70 51h32M74 45v-9h5v9m5 0V29h5v16m5 0V20h5v25',
  people: 'M68 30h31l-7-7m7 7-7 7M101 44H70l7-7m-7 7 7 7',
  search: 'M93 39l10 11M97 30a13 13 0 1 1-26 0a13 13 0 1 1 26 0Z',
  clear: 'M82 49a15 15 0 1 1 15-15M76 33l7 7 17-19',
  calendar: 'M70 23h31v28H70ZM77 19v8m17-8v8M70 32h31M78 41l5 5 10-10',
};
export type Scene = keyof typeof outlines;
export function EmptyScene({ scene }: { scene: Scene }) {
  return (
    <Animated.View
      entering={CONTENT_ENTER}
      style={styles.scene}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg
        width={120}
        height={64}
        viewBox="0 0 120 64"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <Path d="M8 55h104M13 50h6m84 0h4" stroke={theme.colors.textSecondary} opacity={0.3} />
        <Path d={outlines[scene]} stroke={theme.colors.textSecondary} strokeWidth={1.8} />
        <Path d="M61 9v8m-4-4h8M106 12v4m-2-2h4" stroke={theme.colors.primary} strokeWidth={2} />
      </Svg>
      <View style={styles.suu}>
        <SuuIllustration size={44} pose="peek" animate={false} />
      </View>
    </Animated.View>
  );
}
const styles = themedStyles(() =>
  StyleSheet.create({
    scene: { width: 120, height: 64 },
    suu: { position: 'absolute', top: 10, left: 18 },
  })
);
