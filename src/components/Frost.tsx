import { View, StyleSheet } from 'react-native';
import { GrowFill } from '@/components/GrowFill';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';

/** A fine line filled to `pct` in `color`. */
export function PaceBar({
  pct,
  color,
  animKey,
  accessibilityLabel,
}: {
  pct: number;
  color: string;
  animKey: string;
  /** Read out for the bar, which is otherwise decorative. */
  accessibilityLabel?: string;
}) {
  return (
    <View
      style={frost.paceWrap}
      accessible={accessibilityLabel != null}
      accessibilityLabel={accessibilityLabel}
    >
      <View style={frost.paceTrack}>
        <GrowFill
          animKey={animKey}
          pct={Math.max(0, Math.min(100, pct))}
          style={[frost.paceFill, { backgroundColor: color }]}
        />
      </View>
    </View>
  );
}

const frost = themedStyles(() =>
  StyleSheet.create({
    paceWrap: { justifyContent: 'center', marginTop: 2 },
    paceTrack: {
      height: 2,
      borderRadius: 1,
      backgroundColor: theme.colors.borderSoft,
      overflow: 'hidden',
    },
    paceFill: { height: '100%', borderRadius: 1 },
  })
);
