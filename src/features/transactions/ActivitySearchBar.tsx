import type { RefObject } from 'react';
import { View, type TextInputInstance } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { HeaderIconButton } from '@/components/AppHeader';
import { TextInput } from '@/components/Text';
import { theme } from '@/constants/theme';
import { styles } from './transactions.styles';

/** The search box that takes the place of the period controls in the header while search is open. */
export function ActivitySearchBar({
  inputRef,
  query,
  onChangeQuery,
  onSubmit,
  onClear,
}: {
  inputRef: RefObject<TextInputInstance | null>;
  query: string;
  onChangeQuery: (query: string) => void;
  onSubmit: () => void;
  onClear: () => void;
}) {
  return (
    <View style={styles.searchBarRow}>
      <View style={styles.searchBar}>
        <TextInput
          ref={inputRef}
          value={query}
          onChangeText={onChangeQuery}
          placeholder="Search all dates…"
          placeholderTextColor={theme.colors.textMuted}
          style={styles.searchInput}
          autoFocus
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          onSubmitEditing={onSubmit}
          accessibilityLabel="Search entries"
        />
        {/* Both marks end on the gutter, so the first letter swaps one for the other in place. */}
        {query.length > 0 ? (
          <View style={styles.searchClearButton}>
            <HeaderIconButton icon="x" size={44} label="Clear search" onPress={onClear} />
          </View>
        ) : (
          <Feather name="search" size={17} color={theme.colors.textMuted} />
        )}
      </View>
    </View>
  );
}
