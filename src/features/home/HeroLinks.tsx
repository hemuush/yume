import { Pressable, View } from 'react-native';
import { Text } from '@/components/Text';
import { withPressed } from '@/lib/pressed';
import { styles } from './hero.styles';

function TextLink({
  ruled = false,
  label,
  spokenLabel = label,
  active = false,
  expanded,
  onPressIn,
  onPress,
}: {
  /** A fine rule on its left, between it and the link before. */
  ruled?: boolean;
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
      style={withPressed([styles.link, ruled && styles.linkRuled])}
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
          ruled={!!spendingLabel}
          label={pickedDay ? `Day ${pickedDay.day}` : 'Choose day'}
          spokenLabel={pickedDay ? `Change day, ${pickedDay.name}` : 'Choose day'}
          active={pickedDay != null}
          expanded={pickerOpen}
          onPress={onChooseDay}
        />
      )}
      {onInsights && (
        <TextLink
          ruled={!!(spendingLabel || onChooseDay)}
          label="Insights"
          spokenLabel="See spending insights"
          onPress={onInsights}
        />
      )}
      {sum && (
        <TextLink
          ruled={!!(spendingLabel || onChooseDay || onInsights)}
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
