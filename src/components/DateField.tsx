import { useState } from 'react';
import { View, Pressable, StyleSheet, Keyboard } from 'react-native';
import { Text } from '@/components/Text';
import Feather from '@expo/vector-icons/Feather';
import { CalendarSheet } from '@/components/CalendarSheet';
import { theme } from '@/constants/theme';
import { FIELD_LABEL } from '@/constants/textStyles';
import { dayMonthYear } from '@/lib/dateLabels';
import { haptics } from '@/lib/haptics';
import { toLocalIsoDate, addDaysToIsoDate } from '@/lib/date';
import { Chip } from './Chip';
import { withPressed } from '@/lib/pressed';
import { themedStyles } from '@/theme/themedStyles';

/**
 * A form's date: an underlined field that opens CalendarSheet instead of three typed boxes. `pastFacing` fields get
 * Today/Yesterday chips under it; future-facing ones (first EMI, goal deadline) don't. Value is YYYY-MM-DD.
 */
export function DateField({
  label,
  value,
  onChange,
  minDate,
  maxDate,
  pastFacing,
}: {
  label: string;
  value: string;
  onChange: (iso: string) => void;
  minDate?: string;
  maxDate?: string;
  pastFacing?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const today = toLocalIsoDate(new Date());
  const yesterday = addDaysToIsoDate(today, -1);
  const quick = pastFacing
    ? [
        { iso: today, label: 'Today' },
        { iso: yesterday, label: 'Yesterday' },
      ].filter((q) => (!minDate || q.iso >= minDate) && (!maxDate || q.iso <= maxDate))
    : [];

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <Pressable
        onPress={() => {
          Keyboard.dismiss();
          haptics.tap();
          setOpen(true);
        }}
        style={withPressed(styles.field)}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${dayMonthYear(value)}. Change`}
      >
        <Text style={styles.value}>{dayMonthYear(value)}</Text>
        <Feather name="chevron-right" size={16} color={theme.colors.textMuted} />
      </Pressable>
      {quick.length > 0 && (
        <View style={styles.quick}>
          {quick.map((q) => (
            <Chip
              key={q.label}
              label={q.label}
              accessibilityLabel={`${label}: ${q.label}`}
              active={value === q.iso}
              onPress={() => {
                Keyboard.dismiss();
                if (value !== q.iso) haptics.tap();
                onChange(q.iso);
              }}
            />
          ))}
        </View>
      )}
      <CalendarSheet
        visible={open}
        value={value}
        minDate={minDate}
        maxDate={maxDate}
        title={label}
        onClose={() => setOpen(false)}
        onPick={onChange}
      />
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    wrap: { marginBottom: 12 },
    label: FIELD_LABEL,
    field: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      minHeight: 44,
      paddingVertical: 8,
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.borderSoft,
    },
    value: {
      flexShrink: 1,
      fontFamily: theme.font.body,
      fontSize: theme.typeSize.title,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textPrimary,
    },
    quick: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  })
);
