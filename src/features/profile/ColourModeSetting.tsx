import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useStacked } from '@/hooks/useStacked';
import { SettingsRow } from '@/components/SettingsRow';
import { SheetTabs } from '@/components/SheetTabs';
import type { AppearancePreference } from '@/theme/scheme';
import { themedStyles } from '@/theme/themedStyles';

const OPTIONS: { label: string; value: AppearancePreference }[] = [
  { label: 'System', value: 'system' },
  { label: 'Light', value: 'light' },
  { label: 'Dark', value: 'dark' },
];

/** The colour mode row: keep all three choices together below the label when space is tight. */
export const ColourModeSetting = memo(function ColourModeSetting({
  value,
  onChange,
}: {
  value: AppearancePreference;
  onChange: (next: AppearancePreference) => void;
}) {
  const stacked = useStacked('early');
  const tray = (
    <View style={stacked ? styles.below : styles.tray}>
      <SheetTabs ledgerStyle options={OPTIONS} value={value} onChange={onChange} />
    </View>
  );
  return (
    <>
      <SettingsRow
        compact
        icon="theme-light-dark"
        tone="lavender"
        label="Colour mode"
        right={stacked ? undefined : tray}
      />
      {stacked && tray}
    </>
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    tray: { flex: 1, minWidth: 190, maxWidth: 230 },
    below: { marginHorizontal: 14, marginBottom: 10 },
  })
);
