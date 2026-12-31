import { View, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { CompletionCard } from '@/components/CompletionCard';
import { theme } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import { usePrivacy } from '@/theme/PrivacyContext';
import { themedStyles } from '@/theme/themedStyles';

/** The sealed note remains readable in the completed goal's existing scrollable sheet. */
export function GoalLetterReveal({ goalName, note, targetAmountMinor }: GoalLetterRevealProps) {
  const { hideAmounts } = usePrivacy();
  if (hideAmounts) return <CompletionCard title="Progress saved" detail="Your savings progress is hidden." />;
  return (
    <CompletionCard
      title="Goal reached"
      detail={`${goalName} reached its ${formatMoney(targetAmountMinor)} target.`}
    >
      {note && (
        <View style={styles.letterBox}>
          <Text style={styles.label}>A note from when you started</Text>
          <Text style={styles.letterText}>{note}</Text>
        </View>
      )}
    </CompletionCard>
  );
}
interface GoalLetterRevealProps {
  goalName: string;
  note: string | null;
  targetAmountMinor: number;
}
const styles = themedStyles(() =>
  StyleSheet.create({
    letterBox: { gap: 6, paddingVertical: 8 },
    label: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      lineHeight: 19,
      textAlign: 'center',
      color: theme.colors.textPrimary,
    },
    letterText: {
      fontFamily: theme.font.body,
      fontSize: 15,
      lineHeight: 23,
      textAlign: 'center',
      color: theme.colors.textSecondary,
    },
  })
);
