import { getScheme } from '@/theme/scheme';
import { forwardRef, useState } from 'react';
import { View, StyleSheet, TextInputProps, type TextInputInstance } from 'react-native';
import { Text, TextInput } from '@/components/Text';
import { theme } from '@/constants/theme';
import { FieldError } from './FieldError';
import { fieldStyles } from './fieldStyles';
import { FIELD_LABEL } from '@/constants/textStyles';
import { shade } from '@/lib/color';
import { themedStyles, themedValue } from '@/theme/themedStyles';

/** Selected text in light mode: a soft sky behind the dark ink. Dark mode takes TextInput's own. */
const SELECTION = themedValue(() => ({ light: shade(theme.colors.primary, 78, -30) }));

interface Props extends TextInputProps {
  label: string;
  /** Why what is in this field is refused: a red edge, and the words below. */
  error?: string | null;
}

/** A labelled text field: its name, then the box it is typed in. */
export const FormInput = forwardRef<TextInputInstance, Props>(function FormInput(
  { label, error, style, onFocus, onBlur, ...rest },
  ref
) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        ref={ref}
        accessibilityLabel={label}
        style={[
          fieldStyles.box,
          styles.input,
          focused && fieldStyles.focused,
          !!error && fieldStyles.wrong,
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
    label: FIELD_LABEL,
    input: {
      marginTop: 6,
      paddingVertical: 8,
      fontSize: theme.typeSize.title,
      fontFamily: theme.font.body,
      color: theme.colors.textPrimary,
    },
  })
);
