import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccentRule } from '@/components/AccentRule';
import { EYEBROW } from '@/constants/textStyles';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { withPressed } from '@/lib/pressed';
import type { AppearancePreference } from '@/theme/scheme';
import { themedStyles } from '@/theme/themedStyles';

const OPTIONS: { label: string; value: AppearancePreference }[] = [
  { label: 'System', value: 'system' },
  { label: 'Light', value: 'light' },
  { label: 'Dark', value: 'dark' },
];

/** The colour mode: three words, the chosen one over a short rule. */
export const ColourModeSetting = memo(function ColourModeSetting({
  value,
  onChange,
}: {
  value: AppearancePreference;
  onChange: (next: AppearancePreference) => void;
}) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Colour mode">
      <Text style={styles.title}>Colour mode</Text>
      <View style={styles.row}>
        {OPTIONS.map((option) => {
          const selected = value === option.value;
          return (
            <Pressable
              key={option.value}
              onPress={() => onChange(option.value)}
              accessibilityRole="radio"
              accessibilityLabel={`${option.label} colour mode`}
              accessibilityState={{ selected, checked: selected }}
              style={withPressed(styles.option)}
            >
              <Text style={[styles.label, selected && styles.labelSelected]}>{option.label}</Text>
              <AccentRule style={!selected && styles.unmarked} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    title: { ...EYEBROW, marginTop: 8 },
    row: { flexDirection: 'row', paddingBottom: 4 },
    option: { flex: 1, minWidth: 0, minHeight: 48, alignItems: 'center', justifyContent: 'center', gap: 6 },
    label: { fontFamily: theme.font.body, fontSize: 13, color: theme.colors.textSecondary },
    labelSelected: { fontFamily: theme.font.bodyBold, color: theme.colors.textPrimary },
    unmarked: { opacity: 0 },
  })
);
