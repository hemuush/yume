import { getScheme } from '@/theme/scheme';
import { forwardRef, useState } from 'react';
import { View, StyleSheet, TextInputProps, type TextInputInstance } from 'react-native';
import { Text, TextInput } from '@/components/Text';
import { theme } from '@/constants/theme';
import { useSheetSurface } from './SheetSurface';
import { FIELD_LABEL } from '@/constants/textStyles';
import { shade } from '@/lib/color';
import { themedStyles, themedValue } from '@/theme/themedStyles';

/** Selected text in light mode: a soft sky behind the dark ink. Dark mode takes TextInput's own. */
const SELECTION = themedValue(() => ({ light: shade(theme.colors.primary, 78, -30) }));

interface Props extends TextInputProps {
  label: string;
}

export const FormInput = forwardRef<TextInputInstance, Props>(function FormInput(
  { label, style, onFocus, onBlur, ...rest },
  ref
) {
  const inSheet = useSheetSurface();
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        ref={ref}
        accessibilityLabel={label}
        style={[styles.input, inSheet && styles.sheetInput, focused && styles.inputFocused, style]}
        {...(getScheme() === 'light' && { selectionColor: SELECTION.light })}
        cursorColor={theme.colors.action}
        placeholderTextColor={theme.colors.textMuted}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        {...rest}
      />
    </View>
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    wrap: { marginBottom: 12 },
    label: { ...FIELD_LABEL, marginBottom: 6 },
    input: {
      // A transparent border by default so the focus ring can appear without
      // shifting the field's height.
      borderWidth: 1,
      borderColor: theme.colors.borderSoft,
      borderRadius: theme.radius.lg,
      paddingHorizontal: 14,
      paddingVertical: 10,
      minHeight: 48,
      fontSize: 13,
      fontFamily: theme.font.body,
      color: theme.colors.textPrimary,
      backgroundColor: theme.colors.surfaceAlt,
    },
    // A soft tinted field on the white sheet, with no outline until it is focused.
    sheetInput: {
      backgroundColor: getScheme() === 'dark' ? theme.colors.surfaceAlt : theme.colors.home.surface,
      borderColor: theme.colors.home.edge,
      borderRadius: 16,
      minHeight: 48,
      fontSize: 15,
      fontFamily: theme.font.body,
    },
    inputFocused: {
      borderColor: theme.colors.action,
      backgroundColor: theme.colors.surface,
    },
  })
);
