import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { ScaleButton } from '@/components/ScaleButton';
import { SCREEN } from '@/components/screenStyles';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { dayMonthMaybeYear } from '@/lib/dateLabels';
import type { NextStep } from '@/lib/portfolio';
import { themedStyles } from '@/theme/themedStyles';

/** The one thing worth doing next, with its button: a value to update, a date to add, or the next SIP. */
export const NextStepCard = memo(function NextStepCard({
  step,
  sipAmount,
  onPress,
}: {
  step: NextStep;
  /** The next SIP's amount, already worded (it may be hidden). */
  sipAmount?: string;
  onPress: (step: NextStep) => void;
}) {
  const { icon, title, sub, action } = words(step, sipAmount);
  const calls = step.kind === 'value' || step.kind === 'date';
  return (
    <ScaleButton
      onPress={() => onPress(step)}
      style={styles.card}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${sub}. ${action}`}
    >
      <View style={[styles.tile, calls ? styles.tileCalls : styles.tileCalm]}>
        <Feather name={icon} size={18} color={calls ? theme.colors.warnInk : theme.colors.link} />
      </View>
      <View style={styles.copy}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.sub}>{sub}</Text>
      </View>
      <View style={[styles.button, calls && styles.buttonCalls]}>
        <Text style={[styles.buttonText, calls && styles.buttonTextCalls]}>{action}</Text>
      </View>
    </ScaleButton>
  );
});

function words(
  step: NextStep,
  sipAmount = ''
): { icon: 'clock' | 'calendar' | 'check'; title: string; sub: string; action: string } {
  switch (step.kind) {
    case 'value':
      return {
        icon: 'clock',
        title:
          step.holding.ageDays == null
            ? `${step.holding.name} has no value yet`
            : `${step.holding.name}: ${step.holding.ageDays} days old`,
        sub: 'Type in what it’s worth today',
        action: 'Update',
      };
    case 'date':
      return {
        icon: 'calendar',
        title: `When did ${step.holding.name} start?`,
        sub: 'The yearly return needs the date',
        action: 'Add date',
      };
    case 'sip':
      return {
        icon: 'calendar',
        title: `${sipAmount} goes in on ${dayMonthMaybeYear(step.sip.rule.nextRunDate)}`,
        sub: step.sip.holdingName,
        action: 'See SIP',
      };
    default:
      return { icon: 'check', title: 'Every value is fresh', sub: 'Nothing to do today', action: 'Update' };
  }
}

const styles = themedStyles(() =>
  StyleSheet.create({
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      minHeight: 60,
      marginHorizontal: SCREEN.gutter,
      marginTop: 10,
      paddingHorizontal: 12,
      paddingVertical: 11,
      borderRadius: theme.radius.xl,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.borderSoft,
      backgroundColor: theme.colors.surface,
    },
    tile: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
    tileCalls: { backgroundColor: theme.colors.goldTint },
    tileCalm: { backgroundColor: theme.colors.home.selected },
    copy: { flex: 1, minWidth: 0, gap: 2 },
    title: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      lineHeight: 20,
      color: theme.colors.textPrimary,
    },
    sub: {
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 16,
      color: theme.colors.home.secondaryText,
    },
    button: {
      minHeight: 36,
      justifyContent: 'center',
      paddingHorizontal: 15,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.colors.home.control,
    },
    buttonCalls: { backgroundColor: theme.colors.coral },
    buttonText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.textPrimary },
    buttonTextCalls: { color: theme.colors.onCoral },
  })
);
