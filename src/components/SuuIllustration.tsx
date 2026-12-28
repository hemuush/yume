import { Image, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { useAccent } from '@/theme/AccentContext';
import { themedStyles } from '@/theme/themedStyles';

interface Props {
  size?: number;
  pose?: 'default' | 'sleepy';
}

// Suu is the logo itself (the app icon's ring asset, no face); personality comes from the one dot, in the
// theme pack's colour (see `AccentContext`): centered at rest, shrunk/dimmed/drifted down for 'sleepy'.
// It holds still: it always sits beside something to read.

/** The sleeping z's are part of the drawing: not words to read out, and they keep its size at any text size. */
const DECORATIVE = {
  accessible: false,
  accessibilityElementsHidden: true,
  importantForAccessibility: 'no-hide-descendants',
  allowFontScaling: false,
} as const;

export function SuuIllustration({ size = 90, pose = 'default' }: Props) {
  const { dot } = useAccent();
  const sleepy = pose === 'sleepy';
  const dotSize = size * (sleepy ? 0.24 : 0.33);
  const dotOpacity = sleepy ? 0.55 : 1;

  return (
    <View style={{ width: size, height: size }}>
      <Image
        source={require('../../assets/suu-ring.png')}
        style={{ width: size, height: size }}
        resizeMode="contain"
      />
      <View
        style={[
          styles.dot,
          { backgroundColor: dot },
          {
            width: dotSize,
            height: dotSize,
            borderRadius: dotSize / 2,
            opacity: dotOpacity,
            left: size * (sleepy ? 0.5 : 0.47) - dotSize / 2,
            top: size * (sleepy ? 0.34 : 0.24) - dotSize / 2,
          },
        ]}
      />
      {sleepy && (
        <>
          <Text
            {...DECORATIVE}
            style={[styles.z, { fontSize: size * 0.16, right: size * 0.14, top: size * 0.08 }]}
          >
            z
          </Text>
          <Text
            {...DECORATIVE}
            style={[styles.z, { fontSize: size * 0.11, right: size * 0.06, top: size * 0.01 }]}
          >
            z
          </Text>
        </>
      )}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    dot: { position: 'absolute' },
    z: { position: 'absolute', fontFamily: theme.font.roundedBold, color: theme.colors.ink },
  })
);
