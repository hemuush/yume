import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { ChoiceRow } from '@/components/ChoiceRow';
import { EYEBROW } from '@/constants/textStyles';
import { Text } from '@/components/Text';
import type { AppearancePreference } from '@/theme/scheme';
import { themedStyles } from '@/theme/themedStyles';

const OPTIONS: { label: string; value: AppearancePreference }[] = [
  { label: 'System', value: 'system' },
  { label: 'Light', value: 'light' },
  { label: 'Dark', value: 'dark' },
];

/** The colour mode: the same switch as everywhere, at the head of its tile. */
export const ColourModeSetting = memo(function ColourModeSetting({
  value,
  onChange,
}: {
  value: AppearancePreference;
  onChange: (next: AppearancePreference) => void;
}) {
  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>Colour mode</Text>
      <ChoiceRow
        onTile
        label="Colour mode"
        options={OPTIONS}
        value={value}
        onChange={onChange}
        describe={(label) => `${label} colour mode`}
      />
    </View>
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    wrap: { paddingTop: 10, paddingBottom: 12, rowGap: 8 },
    title: EYEBROW,
  })
);
