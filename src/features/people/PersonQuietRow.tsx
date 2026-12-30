import { ScaleButton } from '@/components/ScaleButton';
import { memo } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/Text';
import { PersonWithBalance } from '@/db/people';
import { lastEntryLine, personHue, personInitials } from './people.helpers';
import { styles } from './people.styles';

/** A person with nothing owed either way: a plain row in the "Settled" card, not a tile of their own. */
export const PersonQuietRow = memo(function PersonQuietRow({
  person,
  divider = false,
  onOpen,
}: {
  person: PersonWithBalance;
  /** Every row after the first has a line above it. */
  divider?: boolean;
  /** One function for every row (it is handed the person), so a row is drawn again only when its own person changes. */
  onOpen: (person: PersonWithBalance) => void;
}) {
  return (
    <ScaleButton
      onPress={() => onOpen(person)}
      style={[styles.personRow, divider && styles.rowDivider]}
      accessibilityRole="button"
      accessibilityLabel={`${person.name}, settled`}
    >
      <View style={[styles.tileAvatar, { backgroundColor: personHue(person.id) }]}>
        <Text maxFontSizeMultiplier={1.3} style={styles.tileInitial}>
          {personInitials(person.name)}
        </Text>
      </View>
      <View style={styles.personCopy}>
        <Text style={styles.tileName}>{person.name}</Text>
        <Text style={styles.tileMeta}>{lastEntryLine(person.lastActivityDate)}</Text>
      </View>
    </ScaleButton>
  );
});
