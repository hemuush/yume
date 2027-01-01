import { memo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { TextInput } from './Text';
import { ScaleButton } from './ScaleButton';
import { fieldStyles } from './fieldStyles';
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
  onTile = false,
}: {
  label: string;
  placeholder: string;
  value: string;
  onChangeText: (text: string) => void;
  /** Tells the host when the field has the keyboard. */
  onFocusChange?: (focused: boolean) => void;
  onSubmit?: () => void;
  editable?: boolean;
  /** On a white tile, where a white field would not show: it takes the page's own colour. */
  onTile?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={[fieldStyles.box, styles.box, onTile && styles.onTile, focused && fieldStyles.focused]}>
      <Feather
        accessible={false}
        name="search"
        size={17}
        color={focused ? theme.colors.action : theme.colors.textMuted}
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
          <Feather name="x" size={17} color={theme.colors.textSecondary} />
        </ScaleButton>
      )}
    </View>
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    // A pill, so it is not taken for a field of a form.
    box: {
      flexDirection: 'row',
      alignItems: 'center',
      columnGap: 10,
      borderRadius: theme.radius.pill,
      paddingLeft: 16,
      paddingRight: 4,
    },
    onTile: { backgroundColor: theme.colors.background },
    input: {
      flex: 1,
      minWidth: 0,
      minHeight: 44,
      paddingVertical: 8,
      paddingHorizontal: 0,
      fontFamily: theme.font.body,
      fontSize: 15,
      color: theme.colors.textPrimary,
    },
    clear: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  })
);
