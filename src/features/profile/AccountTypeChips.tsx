import { View } from 'react-native';
import { Chip } from '@/components/Chip';
import { Text } from '@/components/Text';
import { useStacked } from '@/hooks/useStacked';
import { ACCOUNT_CHOICES, type AccountChoice } from './profile.constants';
import { styles } from './profile.styles';

/** What kind of account it is, three to a row (as they fall with large text). */
export function AccountTypeChips({
  value,
  onChange,
}: {
  value: AccountChoice;
  onChange: (choice: AccountChoice) => void;
}) {
  const stacked = useStacked();
  return (
    <>
      <Text style={styles.fieldLabel}>Type</Text>
      <View style={stacked ? styles.chipRow : styles.chipGrid}>
        {ACCOUNT_CHOICES.map((t) => (
          <View key={t.value} style={!stacked && styles.chipThird}>
            <Chip
              fill={!stacked}
              label={t.label}
              active={value === t.value}
              onPress={() => onChange(t.value)}
            />
          </View>
        ))}
      </View>
    </>
  );
}
