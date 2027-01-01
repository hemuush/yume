import { useState } from 'react';
import { Keyboard, View } from 'react-native';
import { Chip } from '@/components/Chip';
import { SearchBox } from '@/components/SearchBox';
import { Text } from '@/components/Text';
import type { Account } from '@/types';
import { styles } from './recurring.styles';

/** The accounts to pick from, opened in place under a row; searchable once there are many. */
export function AccountChoices({
  accounts,
  selectedId,
  onPick,
}: {
  accounts: Account[];
  selectedId: string | null;
  onPick: (id: string) => void;
}) {
  const [query, setQuery] = useState('');
  const searchable = accounts.length > 8;
  const term = searchable ? query.trim().toLocaleLowerCase() : '';
  const matches = term
    ? accounts.filter((account) => account.name.toLocaleLowerCase().includes(term))
    : accounts;
  return (
    <View style={styles.rowPanelGrid}>
      {searchable && (
        <SearchBox
          onTile
          label="Find an account"
          placeholder="Find an account"
          value={query}
          onChangeText={setQuery}
        />
      )}
      {matches.length === 0 ? (
        <Text style={styles.hint}>{term ? 'No matching accounts' : 'No eligible accounts'}</Text>
      ) : (
        <View style={styles.rowPanel}>
          {matches.map((account) => (
            <Chip
              key={account.id}
              onTile
              label={account.name}
              active={selectedId === account.id}
              onPress={() => {
                Keyboard.dismiss();
                onPick(account.id);
              }}
            />
          ))}
        </View>
      )}
    </View>
  );
}
