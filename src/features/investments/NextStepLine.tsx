import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { ScaleButton } from '@/components/ScaleButton';
import { Text } from '@/components/Text';
import { homeInk } from '@/features/home/homeInk';
import { theme } from '@/constants/theme';
import type { NextStep } from '@/lib/portfolio';
import { themedStyles } from '@/theme/themedStyles';

/**
 * The one thing that needs doing, as the last line of the ring's card: a value to update or a start date to add.
 */
export const NextStepLine = memo(function NextStepLine({
  step,
  onPress,
}: {
  step: NextStep;
  onPress: (step: NextStep) => void;
}) {
  const { name, ageDays } = step.holding;
  const text =
    step.kind === 'date'
      ? `When did ${name} start?`
      : ageDays == null
        ? `${name} has no value yet`
        : `${name}: ${ageDays} days old`;
  const action = step.kind === 'date' ? 'Add date' : 'Update';
  return (
    <ScaleButton
      onPress={() => onPress(step)}
      style={styles.line}
      accessibilityRole="button"
      accessibilityLabel={`${text}. ${action}`}
    >
      <Feather name={step.kind === 'date' ? 'calendar' : 'clock'} size={15} color={theme.colors.warnInk} />
      <Text style={styles.text}>{text}</Text>
      <View style={styles.action}>
        <Text style={styles.actionText}>{action}</Text>
        <Feather name="chevron-right" size={15} color={theme.colors.link} />
      </View>
    </ScaleButton>
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    line: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      minHeight: 44,
      paddingHorizontal: 16,
      paddingVertical: 8,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: homeInk.divider,
    },
    text: {
      flex: 1,
      minWidth: 0,
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      lineHeight: 18,
      color: theme.colors.textPrimary,
    },
    action: { flexDirection: 'row', alignItems: 'center', gap: 2 },
    actionText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.link },
  })
);
