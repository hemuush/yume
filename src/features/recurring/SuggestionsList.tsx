import { View, Pressable } from 'react-native';
import { Text } from '@/components/Text';
import Feather from '@expo/vector-icons/Feather';
import { ListCard } from '@/components/SummaryCard';
import { planWorkspaceCard } from '@/features/plan/plan.styles';
import { CategoryIcon } from '@/components/CategoryIcon';
import { MovingRow } from '@/components/MovingRow';
import { SubscriptionSuggestion } from '@/db/subscriptions';
import { formatMoney } from '@/lib/money';
import { theme } from '@/constants/theme';
import { ROW_ICON } from '@/features/shared/rowMetrics';
import { styles } from './recurring.styles';
import { SectionHead } from './SectionHead';
import { dayMonth } from '@/lib/dateLabels';
import { withPressed } from '@/lib/pressed';
import { categorySentence } from '@/lib/categoryLabel';
import { RowRule } from '@/features/shared/RowRule';

/**
 * "Not set up yet": subscriptions and monthly charges that don't have a rule.
 * "Schedule it" opens the ordinary rule form filled in; ✕ hides one for good.
 */
export function SuggestionsList({
  suggestions,
  onMakeRecurring,
  onHide,
}: {
  suggestions: SubscriptionSuggestion[];
  onMakeRecurring: (s: SubscriptionSuggestion) => void;
  onHide: (s: SubscriptionSuggestion) => void;
}) {
  if (suggestions.length === 0) return null;
  return (
    <>
      <SectionHead title="Not set up yet" />
      <ListCard style={[styles.list, planWorkspaceCard]}>
        {suggestions.map((s, i) => (
          <MovingRow key={s.key} style={styles.suggestion}>
            {i > 0 && <RowRule />}
            <View style={styles.suggestionHead}>
              <CategoryIcon name={s.icon} color={s.color} square={ROW_ICON} size={18} />
              <View style={styles.ruleCopy}>
                <Text style={styles.rowTitle}>{categorySentence(s.categoryName, s.parentName)}</Text>
                <Text style={styles.rowSub}>
                  {s.source === 'pattern'
                    ? `${formatMoney(s.amountMinor, s.currency)} each month · ${s.months} months in a row`
                    : `${formatMoney(s.amountMinor, s.currency)} on ${dayMonth(s.date)}`}
                </Text>
              </View>
            </View>
            <View style={styles.suggestionActions}>
              <Pressable
                style={withPressed(styles.make)}
                hitSlop={{ top: 6, bottom: 6 }}
                onPress={() => onMakeRecurring(s)}
                accessibilityRole="button"
                accessibilityLabel={`Schedule ${categorySentence(s.categoryName, s.parentName)}`}
              >
                <Text style={styles.makeText}>Schedule it</Text>
              </Pressable>
              <Pressable
                style={withPressed(styles.hide)}
                onPress={() => onHide(s)}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={`Hide ${categorySentence(s.categoryName, s.parentName)}`}
              >
                <Feather name="x" size={15} color={theme.colors.textMuted} />
              </Pressable>
            </View>
          </MovingRow>
        ))}
      </ListCard>
    </>
  );
}
