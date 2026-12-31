import { getScheme } from '@/theme/scheme';
import { forwardRef, useState } from 'react';
import { View, StyleSheet, TextInputProps, type TextInputInstance } from 'react-native';
import { Text, TextInput } from '@/components/Text';
import { theme } from '@/constants/theme';
import { useSheetSurface } from './SheetSurface';
import { FieldError } from './FieldError';
import { FIELD_LABEL } from '@/constants/textStyles';
import { shade } from '@/lib/color';
import { themedStyles, themedValue } from '@/theme/themedStyles';

/** Selected text in light mode: a soft sky behind the dark ink. Dark mode takes TextInput's own. */
const SELECTION = themedValue(() => ({ light: shade(theme.colors.primary, 78, -30) }));

interface Props extends TextInputProps {
  label: string;
  /** Why what is in this field is refused: a red edge, and the words under it. */
  error?: string | null;
}

export const FormInput = forwardRef<TextInputInstance, Props>(function FormInput(
  { label, error, style, onFocus, onBlur, ...rest },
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
        style={[
          styles.input,
          inSheet && styles.sheetInput,
          focused && styles.inputFocused,
          !!error && styles.inputWrong,
          style,
        ]}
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
      <FieldError message={error} />
    </View>
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    wrap: { marginBottom: 12 },
    label: { ...FIELD_LABEL, marginBottom: 6 },
    input: {
      borderWidth: 1,
      borderColor: theme.colors.borderSoft,
      borderRadius: theme.radius.lg,
      paddingHorizontal: 14,
      paddingVertical: 10,
      minHeight: 48,
      fontSize: theme.typeSize.row,
      fontFamily: theme.font.body,
      color: theme.colors.textPrimary,
      backgroundColor: theme.colors.surfaceAlt,
    },
    sheetInput: {
      backgroundColor: getScheme() === 'dark' ? theme.colors.surfaceAlt : theme.colors.home.surface,
      borderColor: theme.colors.home.edge,
    },
    inputWrong: { borderColor: theme.colors.expenseText, borderWidth: 1.5 },
    inputFocused: {
      borderColor: theme.colors.action,
      backgroundColor: theme.colors.surface,
    },
  })
);
