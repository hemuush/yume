import { memo, useCallback } from 'react';
import { View, Pressable, Animated, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import Feather from '@expo/vector-icons/Feather';
import { theme } from '@/constants/theme';
import { usePressScale } from '@/hooks/usePressScale';
import { haptics } from '@/lib/haptics';
import { PadKey } from '@/lib/padMath';
import { useUiScale } from '@/lib/uiScale';
import { themedStyles } from '@/theme/themedStyles';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

const ROWS: PadKey[][] = [
  ['7', '8', '9', '÷'],
  ['4', '5', '6', '×'],
  ['1', '2', '3', '−'],
  ['.', '0', 'back', '+'],
];
/** Add's pad shares the screen with the amount and the categories, so its rows stop growing here (at 130% text). */
const SKY_KEY_SCALE = 1.15;
const LABELS: Partial<Record<PadKey, string>> = {
  '÷': 'divide',
  '×': 'times',
  '−': 'minus',
  '+': 'plus',
  '.': 'decimal point',
  back: 'delete',
};

/**
 * The Add screen's own number pad instead of the phone keyboard: keeps the category grid in view and does
 * sums (padMath.ts). `children` is the last row (Add to list, Save). Long-press ⌫ clears the amount.
 */
export function AmountPad({
  onKey,
  onClear,
  children,
  sky,
}: {
  onKey: (key: PadKey) => void;
  onClear: () => void;
  /** Add's pad shares its screen with the amount and the choices, so its rows stop growing sooner. */
  sky?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <View style={styles.pad}>
      <View style={padStyles.rows}>
        {ROWS.map((row, r) => (
          <View key={r} style={padStyles.row}>
            {row.map((key) => (
              <KeyButton
                key={key}
                padKey={key}
                onKey={onKey}
                onClear={key === 'back' ? onClear : undefined}
                sky={sky}
              />
            ))}
          </View>
        ))}
      </View>
      {children && <View style={styles.actions}>{children}</View>}
    </View>
  );
}

/**
 * One key of the pad. It compares its props by identity, so a pad whose keys, clear command and colours are the same is
 * not drawn again when what is around it is (every digit typed redraws the footer that holds it).
 */
const KeyButton = memo(function KeyButton({
  padKey,
  onKey,
  onClear,
  sky,
}: {
  padKey: PadKey;
  onKey: (key: PadKey) => void;
  onClear: (() => void) | undefined;
  sky: boolean | undefined;
}) {
  const onPress = useCallback(() => onKey(padKey), [onKey, padKey]);
  return <PadButton sky={sky} padKey={padKey} onPress={onPress} onLongPress={onClear} />;
});

export function PadButton({
  padKey,
  onPress,
  onLongPress,
  compact,
  sky = false,
}: {
  padKey: PadKey;
  onPress: () => void;
  onLongPress?: () => void;
  /** A shorter key, for the pad docked under a sheet. */
  compact?: boolean;
  sky?: boolean;
}) {
  const { animatedStyle, onPressIn, onPressOut } = usePressScale(0.97);
  const uiScale = useUiScale();
  const operator = padKey === '÷' || padKey === '×' || padKey === '−' || padKey === '+';
  return (
    <AnimatedPressable
      style={[
        styles.key,
        operator && styles.keyOperator,
        {
          minHeight: Math.max(
            theme.accessibility.minTouchTarget,
            Math.ceil((compact ? 42 : 44) * (sky ? Math.min(uiScale, SKY_KEY_SCALE) : uiScale))
          ),
        },
        animatedStyle,
      ]}
      onPress={() => {
        haptics.tap();
        onPress();
      }}
      onLongPress={
        onLongPress &&
        (() => {
          haptics.warn();
          onLongPress();
        })
      }
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      accessibilityRole="button"
      accessibilityLabel={LABELS[padKey] ?? padKey}
      accessibilityHint={padKey === 'back' ? 'Hold to clear the amount' : undefined}
    >
      {padKey === 'back' ? (
        <Feather name="delete" size={19} color={theme.colors.ink} />
      ) : (
        <Text style={[styles.keyText, operator && styles.keyOperatorText]}>{padKey}</Text>
      )}
    </AnimatedPressable>
  );
}

/** The room between two keys, across and down. */
const KEY_GAP = 6;

/** How the keys stand together, here and on the pad docked under a sheet. */
export const padStyles = themedStyles(() =>
  StyleSheet.create({
    rows: { rowGap: KEY_GAP },
    // Digits keep their places in a right-to-left language, as on every phone's pad.
    row: { flexDirection: 'row', direction: 'ltr', columnGap: KEY_GAP },
  })
);

const styles = themedStyles(() =>
  StyleSheet.create({
    pad: { gap: 8 },
    actions: { flexDirection: 'row', gap: 12 },
    // White keys; the sum keys are a pale sky.
    key: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: theme.radius.lg,
      backgroundColor: theme.colors.surface,
    },
    keyOperator: { backgroundColor: theme.colors.primaryTint },
    keyText: { fontFamily: theme.font.body, fontSize: 22, color: theme.colors.textPrimary },
    keyOperatorText: { color: theme.colors.link },
  })
);
