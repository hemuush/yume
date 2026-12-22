import { memo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { TextInput } from './Text';
import { ScaleButton } from './ScaleButton';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';

/** Keep focus changes local so typing into search doesn't redraw the list just to change its border. */
export const SearchBox = memo(function SearchBox({
  label,
  placeholder,
  value,
  onChangeText,
  onFocusChange,
  onSubmit,
  editable = true,
}: {
  label: string;
  placeholder: string;
  value: string;
  onChangeText: (text: string) => void;
  /** Tells the host when the field has the keyboard. */
  onFocusChange?: (focused: boolean) => void;
  onSubmit?: () => void;
  editable?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={[styles.box, focused && styles.focused]}>
      <Feather
        accessible={false}
        name="search"
        size={17}
        color={focused ? theme.colors.link : theme.colors.textMuted}
      />
      <TextInput
        accessibilityLabel={label}
        placeholder={placeholder}
        value={value}
        onChangeText={onChangeText}
        onFocus={() => {
          setFocused(true);
          onFocusChange?.(true);
        }}
        onBlur={() => {
          setFocused(false);
          onFocusChange?.(false);
        }}
        onSubmitEditing={onSubmit}
        editable={editable}
        placeholderTextColor={theme.colors.textMuted}
        returnKeyType="search"
        autoCapitalize="none"
        autoCorrect={false}
        style={styles.input}
      />
      {!!value && (
        <ScaleButton
          accessibilityRole="button"
          accessibilityLabel="Clear search"
          onPress={() => onChangeText('')}
          style={styles.clear}
        >
          <Feather name="x" size={17} color={theme.colors.link} />
        </ScaleButton>
      )}
    </View>
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    box: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingLeft: 14,
      backgroundColor: theme.colors.home.surface,
      borderRadius: theme.radius.pill,
      borderWidth: 1,
      borderColor: theme.colors.home.edge,
    },
    focused: { borderColor: theme.colors.link },
    input: {
      flex: 1,
      minWidth: 0,
      minHeight: 44,
      paddingVertical: 8,
      paddingRight: 10,
      fontFamily: theme.font.body,
      fontSize: 15,
      color: theme.colors.textPrimary,
    },
    clear: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22 },
  })
);
