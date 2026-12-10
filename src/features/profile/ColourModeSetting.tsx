import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { SettingsRow } from '@/components/SettingsRow';
import { SheetTabs } from '@/components/SheetTabs';
import type { AppearancePreference } from '@/theme/scheme';
import { themedStyles } from '@/theme/themedStyles';

const OPTIONS: { label: string; value: AppearancePreference }[] = [
  { label: 'System', value: 'system' },
  { label: 'Light', value: 'light' },
  { label: 'Dark', value: 'dark' },
];

/** The colour mode row: the label and, on the same row, System | Light | Dark in the raised-pill tray. */
export const ColourModeSetting = memo(function ColourModeSetting({
  value,
  onChange,
}: {
  value: AppearancePreference;
  onChange: (next: AppearancePreference) => void;
}) {
  return (
    <SettingsRow
      compact
      icon="theme-light-dark"
      tone="coral"
      label="Colour mode"
      right={
        <View style={styles.tray}>
          <SheetTabs ledgerStyle options={OPTIONS} value={value} onChange={onChange} />
        </View>
      }
    />
  );
});

const styles = themedStyles(() => StyleSheet.create({ tray: { flex: 1, minWidth: 190, maxWidth: 230 } }));
