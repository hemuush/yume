import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, type StyleProp, type TextStyle } from 'react-native';
import { Text } from './Text';
import { theme } from '@/constants/theme';
import { asHint } from '@/lib/sentence';
import { themedStyles } from '@/theme/themedStyles';

/**
 * Why a form could not be saved, drawn beside its button. It is read out as it appears: a screen reader's focus stays
 * on Save, and a live region is not reliable for text that is only added to the screen when there is something to say.
 */
export function FormError({
  message: raw,
  style,
}: {
  message: string | null | undefined;
  /** Placement, or a form's own text style. */
  style?: StyleProp<TextStyle>;
}) {
  const message = raw && asHint(raw);
  useEffect(() => {
    if (message) void AccessibilityInfo.announceForAccessibility(message);
  }, [message]);
  if (!message) return null;
  return (
    <Text accessibilityRole="alert" style={[styles.text, style]}>
      {message}
    </Text>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    text: { fontFamily: theme.font.body, fontSize: 13, color: theme.colors.expenseText },
  })
);
