import { Pressable, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { withPressed } from '@/lib/pressed';
import { homeInk } from '@/theme/ink';
import { styles } from './hero.styles';

function LinkChip({
  icon,
  label,
  spokenLabel = label,
  active = false,
  expanded,
  onPress,
}: {
  icon: React.ComponentProps<typeof Feather>['name'];
  label: string;
  spokenLabel?: string;
  active?: boolean;
  /** Set on a chip that opens something over the card. */
  expanded?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={spokenLabel}
      accessibilityState={expanded == null ? undefined : { expanded }}
      onPress={onPress}
      style={withPressed([styles.linkChip, active && styles.activeDay])}
    >
      <Feather name={icon} size={15} color={homeInk.link} />
      <Text style={styles.linkChipText}>{label}</Text>
    </Pressable>
  );
}

/** The month card's own links under the dial: the spending bars, a day of the month, and Reports. */
export function HeroLinks({
  spendingLabel,
  onSpending,
  pickedDay,
  pickerOpen,
  onChooseDay,
  onInsights,
}: {
  /** What the bars show for this period; null when there are none. */
  spendingLabel: string | null;
  onSpending: () => void;
  /** The day picked on the dial, with its spoken name. */
  pickedDay: { day: number; name: string } | null;
  pickerOpen: boolean;
  onChooseDay?: () => void;
  onInsights?: () => void;
}) {
  if (!spendingLabel && !onChooseDay && !onInsights) return null;
  return (
    <View style={styles.linkRow}>
      {spendingLabel && <LinkChip icon="bar-chart-2" label={spendingLabel} onPress={onSpending} />}
      {onChooseDay && (
        <LinkChip
          icon="calendar"
          label={pickedDay ? `Day ${pickedDay.day}` : 'Choose day'}
          spokenLabel={pickedDay ? `Change day, ${pickedDay.name}` : 'Choose day'}
          active={pickedDay != null}
          expanded={pickerOpen}
          onPress={onChooseDay}
        />
      )}
      {onInsights && (
        <LinkChip
          icon="pie-chart"
          label="Insights"
          spokenLabel="See spending insights"
          onPress={onInsights}
        />
      )}
    </View>
  );
}
