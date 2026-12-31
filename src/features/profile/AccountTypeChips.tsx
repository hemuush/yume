import { View } from 'react-native';
import { Chip } from '@/components/Chip';
import { Text } from '@/components/Text';
import { ACCOUNT_CHOICES, type AccountChoice } from './profile.constants';
import { styles } from './profile.styles';

/** What kind of account it is, as chips that wrap. */
export function AccountTypeChips({
  value,
  onChange,
}: {
  value: AccountChoice;
  onChange: (choice: AccountChoice) => void;
}) {
  return (
    <>
      <Text style={styles.fieldLabel}>Type</Text>
      <View style={styles.chipRow}>
        {ACCOUNT_CHOICES.map((t) => (
          <Chip key={t.value} label={t.label} active={value === t.value} onPress={() => onChange(t.value)} />
        ))}
      </View>
    </>
  );
}
