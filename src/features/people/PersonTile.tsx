import { ScaleButton } from '@/components/ScaleButton';
import { memo } from 'react';
import { View } from 'react-native';
import { GrowFill } from '@/components/GrowFill';
import { Text } from '@/components/Text';
import ReanimatedAnimated from 'react-native-reanimated';
import { PersonWithBalance } from '@/db/people';
import { formatMoney } from '@/lib/money';
import { roundedMinor } from '@/lib/round';
import { theme } from '@/constants/theme';
import { ROW_LAYOUT, ROW_EXIT } from '@/lib/animation';
import { lastActivityShort, personInitials } from './people.helpers';
import { styles } from './people.styles';
import { useStacked } from '@/hooks/useStacked';

/**
 * One person with an open balance on Friends & Family, as a row in the card of their side: initials, name with
 * their last activity, and the balance at the right, green when they owe you and red when you owe them. Tapping
 * opens the person's sheet, where Settle up lives.
 */
export const PersonTile = memo(function PersonTile({
  person,
  share,
  divider = false,
  onOpen,
}: {
  person: PersonWithBalance;
  /** 0–1: this balance against the biggest on its side, drawn as the thin bar under the name. */
  share: number;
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
        style={[styles.personRow, divider && styles.quietDivider]}
        accessibilityRole="button"
        accessibilityHint="Open activity and settlement options"
        accessibilityLabel={`${person.name}, ${owed ? 'Owes you' : 'You owe'} ${formatMoney(Math.abs(dispBalanceMinor))}`}
      >
        <View style={styles.tileAvatar}>
          <Text style={styles.tileInitial}>{personInitials(person.name)}</Text>
        </View>
        <View style={[styles.personDetails, stacked && styles.personDetailsStacked]}>
          <View style={[styles.personCopy, stacked && styles.personCopyStacked]}>
            <Text style={styles.tileName}>{person.name}</Text>
            <View
              style={styles.shareTrack}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              <GrowFill
                animKey={`person-balance:${person.id}`}
                pct={share * 100}
                style={[
                  styles.shareFill,
                  {
                    backgroundColor: owed ? theme.colors.slice.saved : theme.colors.slice.spent,
                  },
                ]}
              />
            </View>
            <Text style={styles.tileMeta}>{lastActivityShort(person.lastActivityDate)}</Text>
          </View>
          <Text
            style={[
              styles.personAmount,
              { color: owed ? theme.colors.incomeText : theme.colors.expenseText },
            ]}
            numberOfLines={stacked ? undefined : 1}
            adjustsFontSizeToFit={!stacked}
          >
            {owed ? '+' : '−'}
            {formatMoney(Math.abs(dispBalanceMinor))}
          </Text>
        </View>
      </ScaleButton>
    </ReanimatedAnimated.View>
  );
});
