import { Collapsible } from '@/components/Collapsible';
import { useState } from 'react';
import { Keyboard, Pressable, StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { CategoryPicker } from '@/components/CategoryPicker';
import { Chip } from '@/components/Chip';
import { Text } from '@/components/Text';
import { FIELD_LABEL } from '@/constants/textStyles';
import { theme } from '@/constants/theme';
import { withPressed } from '@/lib/pressed';
import { themedStyles } from '@/theme/themedStyles';
import type { Category } from '@/types';
import { haptics } from '@/lib/haptics';

/** A wish's or a purchase's category: a field row naming it that opens the picker, and a way to clear it when optional. */
export function WishCategoryField({
  categories,
  value,
  placeholder,
  optional = false,
  onChange,
}: {
  categories: Category[];
  value: string | null;
  placeholder: string;
  optional?: boolean;
  onChange: (id: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const pick = (id: string | null) => {
    Keyboard.dismiss();
    onChange(id);
    setOpen(false);
  };
  const picked = categories.find((c) => c.id === value)?.name;
  return (
    <>
      <Pressable
        style={withPressed(styles.field)}
        accessibilityRole="button"
        accessibilityLabel={picked ? `Category: ${picked}` : placeholder}
        accessibilityState={{ expanded: open }}
        onPress={() => {
          haptics.tap();
          Keyboard.dismiss();
          setOpen(!open);
        }}
      >
        <View style={styles.words}>
          <Text style={styles.label}>Category</Text>
          <Text style={[styles.value, !picked && styles.empty]}>{picked ?? placeholder}</Text>
        </View>
        <Feather name={open ? 'chevron-up' : 'chevron-right'} size={16} color={theme.colors.textMuted} />
      </Pressable>
      {optional && value && <Chip label="Clear category" active={false} onPress={() => pick(null)} />}
      {/* Glides open and shut like every other panel, instead of jumping the sheet. */}
      <Collapsible open={open}>
        {() => <CategoryPicker categories={categories} searchable selectedId={value} onSelect={pick} />}
      </Collapsible>
    </>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    // The same underlined field as a date's, with its label inside the touch area.
    field: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      minHeight: 48,
      paddingBottom: 8,
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.borderSoft,
    },
    words: { flex: 1, minWidth: 0, gap: 8 },
    label: FIELD_LABEL,
    value: { fontFamily: theme.font.body, fontSize: 17, color: theme.colors.textPrimary },
    empty: { color: theme.colors.textMuted },
  })
);
