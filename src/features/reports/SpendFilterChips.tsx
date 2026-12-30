import { View, StyleSheet } from 'react-native';
import { Chip } from '@/components/Chip';
import { themedStyles } from '@/theme/themedStyles';
import type { SpendFilter } from './whatChanged';

const OPTIONS: { label: string; value: SpendFilter }[] = [
  { label: 'All', value: 'all' },
  { label: 'Everyday', value: 'everyday' },
  { label: 'Bills', value: 'bills' },
];

export function SpendFilterChips({
  value,
  onChange,
}: {
  value: SpendFilter;
  onChange: (value: SpendFilter) => void;
}) {
  return (
    <View style={styles.row}>
      {OPTIONS.map((o) => (
        <Chip
          key={o.value}
          label={o.label}
          active={value === o.value}
          onPress={() => onChange(o.value)}
          ledgerStyle
        />
      ))}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({ row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 } })
);
