import { ScaleButton } from '@/components/ScaleButton';
import { memo } from 'react';
import { View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Text } from '@/components/Text';
import ReanimatedAnimated from 'react-native-reanimated';
import { PersonWithBalance } from '@/db/people';
import { formatMoney } from '@/lib/money';
import { roundedMinor } from '@/lib/round';
import { theme } from '@/constants/theme';
import { ROW_LAYOUT, ROW_EXIT } from '@/lib/animation';
import { lastEntryLine, personHue, personInitials } from './people.helpers';
import { styles } from './people.styles';
import { useStacked } from '@/hooks/useStacked';

/**
 * One person with an open balance on Friends & Family, as a row: initials in their own colour, name with their last
 * entry, and at the right the balance with which way it goes. Tapping opens the person’s sheet, where Settle up lives.
 */
export const PersonTile = memo(function PersonTile({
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
  const stacked = useStacked();
  const dispBalanceMinor = roundedMinor(person.balanceMinor);
  const owed = dispBalanceMinor > 0;
  return (
    <ReanimatedAnimated.View layout={ROW_LAYOUT} exiting={ROW_EXIT}>
      <ScaleButton
        onPress={() => onOpen(person)}
        style={[styles.personRow, divider && styles.rowDivider]}
        accessibilityRole="button"
        accessibilityHint="Open activity and settlement options"
        accessibilityLabel={`${person.name}, ${owed ? 'Owes you' : 'You owe'} ${formatMoney(Math.abs(dispBalanceMinor))}`}
      >
        <View style={[styles.tileAvatar, { backgroundColor: personHue(person.id) }]}>
          <Text maxFontSizeMultiplier={1.3} style={styles.tileInitial}>
            {personInitials(person.name)}
          </Text>
        </View>
        <View style={[styles.personDetails, stacked && styles.personDetailsStacked]}>
          <View style={[styles.personCopy, stacked && styles.personCopyStacked]}>
            <Text style={styles.tileName}>{person.name}</Text>
            <Text style={styles.tileMeta}>{lastEntryLine(person.lastActivityDate)}</Text>
          </View>
          <View style={[styles.personBalance, stacked && styles.personBalanceStacked]}>
            <Text
              style={[
                styles.personAmount,
                { color: owed ? theme.colors.incomeText : theme.colors.expenseText },
              ]}
              numberOfLines={stacked ? undefined : 1}
              adjustsFontSizeToFit={!stacked}
            >
              {formatMoney(Math.abs(dispBalanceMinor))}
            </Text>
            <Text style={styles.personSide}>{owed ? 'owes you' : 'you owe'}</Text>
          </View>
        </View>
        <MaterialCommunityIcons
          accessible={false}
          name="chevron-right"
          size={20}
          color={theme.colors.textMuted}
        />
      </ScaleButton>
    </ReanimatedAnimated.View>
  );
});
