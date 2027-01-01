import { Collapsible } from '@/components/Collapsible';
import { useState } from 'react';
import { Keyboard, Pressable, StyleSheet, View } from 'react-native';
import { CategoryPicker } from '@/components/CategoryPicker';
import { Chip } from '@/components/Chip';
import { fieldStyles } from '@/components/fieldStyles';
import { FoldChevron } from '@/components/FoldChevron';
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
    <View style={styles.wrap}>
      <Text style={styles.label}>Category</Text>
      <Pressable
        style={withPressed([fieldStyles.box, styles.field, open && fieldStyles.focused])}
        accessibilityRole="button"
        accessibilityLabel={picked ? `Category: ${picked}` : placeholder}
        accessibilityState={{ expanded: open }}
        onPress={() => {
          haptics.tap();
          Keyboard.dismiss();
          setOpen(!open);
        }}
      >
        <Text style={[styles.value, !picked && styles.empty]}>{picked ?? placeholder}</Text>
        <FoldChevron open={open} size={16} color={theme.colors.textSecondary} />
      </Pressable>
      {/* Glides open and shut like every other panel, instead of jumping the sheet. */}
      <Collapsible open={open}>
        {() => (
          <View style={styles.panel}>
            <CategoryPicker categories={categories} searchable selectedId={value} onSelect={pick} />
          </View>
        )}
      </Collapsible>
      {optional && value && (
        <View style={styles.clear}>
          <Chip label="Clear category" active={false} onPress={() => pick(null)} />
        </View>
      )}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    wrap: { marginBottom: 12 },
    label: FIELD_LABEL,
    field: { flexDirection: 'row', alignItems: 'center', columnGap: 8, marginTop: 6, paddingVertical: 8 },
    value: {
      flex: 1,
      fontFamily: theme.font.body,
      fontSize: theme.typeSize.title,
      color: theme.colors.textPrimary,
    },
    empty: { color: theme.colors.textMuted },
    panel: { paddingTop: 10 },
    clear: { flexDirection: 'row', marginTop: 8 },
  })
);
