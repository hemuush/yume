import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { ChoiceRow } from '@/components/ChoiceRow';
import MaterialCommunityIcons from '@/components/MaterialCommunityIcons';
import { badgeInk, IconBadge } from '@/components/IconBadge';
import { ROW_GAP, ROW_GLYPH } from '@/components/rowMetrics';
import { screenStyles as h } from '@/components/screenStyles';
import { Text } from '@/components/Text';
import type { AppearancePreference } from '@/theme/scheme';
import { themedStyles } from '@/theme/themedStyles';

const OPTIONS: { label: string; value: AppearancePreference }[] = [
  { label: 'System', value: 'system' },
  { label: 'Light', value: 'light' },
  { label: 'Dark', value: 'dark' },
];

/** The colour mode: a row's badge and label, then the same switch as everywhere under them. */
export const ColourModeSetting = memo(function ColourModeSetting({
  value,
  onChange,
}: {
  value: AppearancePreference;
  onChange: (next: AppearancePreference) => void;
}) {
  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <IconBadge>
          <MaterialCommunityIcons name="theme-light-dark" size={ROW_GLYPH} color={badgeInk()} />
        </IconBadge>
        <Text style={h.title}>Colour mode</Text>
      </View>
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
    wrap: { paddingTop: 11, paddingBottom: 12, rowGap: 10 },
    head: { flexDirection: 'row', alignItems: 'center', columnGap: ROW_GAP },
  })
);
