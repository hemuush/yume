import { Pressable, View } from 'react-native';
import { Text } from '@/components/Text';
import { withPressed } from '@/lib/pressed';
import { styles } from './hero.styles';

function TextLink({
  label,
  spokenLabel = label,
  active = false,
  expanded,
  onPressIn,
  onPress,
}: {
  label: string;
  spokenLabel?: string;
  active?: boolean;
  /** Set on a link that opens something: a list over the page, or the sum under it. */
  expanded?: boolean;
  onPressIn?: () => void;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={spokenLabel}
      accessibilityState={expanded == null ? undefined : { expanded }}
      onPressIn={onPressIn}
      onPress={onPress}
      style={withPressed(styles.link)}
    >
      <Text style={[styles.linkText, active && styles.linkTextOn]}>{label}</Text>
    </Pressable>
  );
}

/** The month's own links under its figures: the spending bars, a day of the month, Reports, and the sum. */
export function HeroLinks({
  spendingLabel,
  onSpending,
  pickedDay,
  pickerOpen,
  onChooseDay,
  onInsights,
  sum,
}: {
  /** What the bars show for this period; null when there are none. */
  spendingLabel: string | null;
  onSpending: () => void;
  /** The day picked on the dial, with its spoken name. */
  pickedDay: { day: number; name: string } | null;
  pickerOpen: boolean;
  onChooseDay?: () => void;
  onInsights?: () => void;
  /** The sum behind the figure, which opens right under these links; null when there is nothing to add up. */
  sum: { open: boolean; onWarm: () => void; onToggle: () => void } | null;
}) {
  if (!spendingLabel && !onChooseDay && !onInsights && !sum) return null;
  return (
    <View style={styles.linkRow}>
      {spendingLabel && <TextLink label={spendingLabel} onPress={onSpending} />}
      {onChooseDay && (
        <TextLink
          label={pickedDay ? `Day ${pickedDay.day}` : 'Choose day'}
          spokenLabel={pickedDay ? `Change day, ${pickedDay.name}` : 'Choose day'}
          active={pickedDay != null}
          expanded={pickerOpen}
          onPress={onChooseDay}
        />
      )}
      {onInsights && <TextLink label="Insights" spokenLabel="See spending insights" onPress={onInsights} />}
      {sum && (
        <TextLink
          label={sum.open ? 'Hide breakdown' : 'How it adds up'}
          spokenLabel="How it adds up"
          expanded={sum.open}
          onPressIn={sum.onWarm}
          onPress={sum.onToggle}
        />
      )}
    </View>
  );
}
