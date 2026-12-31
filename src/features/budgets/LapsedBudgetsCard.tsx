import { haptics } from '@/lib/haptics';
import { useAccent } from '@/theme/AccentContext';
import { useState } from 'react';
import { View, Pressable, type StyleProp, type ViewStyle } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { CategoryIcon } from '@/components/CategoryIcon';
import { Collapsible } from '@/components/Collapsible';
import { LapsedBudget } from '@/db/budgets';
import { formatMoney } from '@/lib/money';
import { theme } from '@/constants/theme';
import { withPressed, withPressedTint } from '@/lib/pressed';
import { categorySentence } from '@/lib/categoryLabel';
import { ROW_ICON } from '@/features/shared/rowMetrics';
import { styles } from './budgets.styles';

/** The outline is 36 high; the slop makes the target 48. */
const CONTINUE_SLOP = { top: 6, bottom: 6 };

/**
 * Last month's budgets that have no budget this month. One pill carries them
 * all over; the chevron opens the list to continue them one by one.
 */
export function LapsedBudgetsCard({
  items,
  continuingId,
  continuingAll,
  onContinue,
  onContinueAll,
  style,
}: {
  items: LapsedBudget[];
  continuingId: string | null;
  continuingAll: boolean;
  onContinue: (item: LapsedBudget) => void;
  onContinueAll: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const { accent } = useAccent();
  const [open, setOpen] = useState(false);
  const [warm, setWarm] = useState(false);
  const many = items.length > 1;
  const busy = continuingAll || continuingId != null;

  const continueButton = (
    <Pressable
      style={withPressed(styles.continueBtn)}
      hitSlop={CONTINUE_SLOP}
      onPress={onContinueAll}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel={many ? 'Continue all budgets' : 'Continue budget'}
      accessibilityState={{ disabled: busy, busy: continuingAll }}
    >
      <Text style={styles.continueBtnText}>
        {continuingAll ? 'Continuing…' : many ? 'Continue all' : 'Continue'}
      </Text>
    </Pressable>
  );

  return (
    <View style={[styles.lapsedCard, style]}>
      <View style={styles.lapsedHead}>
        <View style={styles.lapsedHeadText}>
          <Text style={styles.lapsedTitle}>
            {items.length} {items.length === 1 ? 'budget' : 'budgets'} ended last month
          </Text>
          <Text style={styles.lapsedNames} numberOfLines={1}>
            {items.map((i) => categorySentence(i.categoryName, i.parentName)).join(' · ')}
          </Text>
        </View>
        {!many && continueButton}
        {many && (
          <Pressable
            onPressIn={() => setWarm(true)}
            onPress={() => {
              haptics.tap();
              setOpen((v) => !v);
            }}
            hitSlop={10}
            style={withPressedTint(accent, styles.lapsedChevron)}
            accessibilityRole="button"
            accessibilityLabel={open ? 'Hide the list' : 'Choose which to continue'}
            accessibilityState={{ expanded: open }}
          >
            <Feather
              name={open ? 'chevron-up' : 'chevron-down'}
              size={18}
              color={theme.colors.textSecondary}
            />
          </Pressable>
        )}
      </View>
      {/* With several, the pill has a line of its own: beside the names it pushed the arrow onto one by itself. */}
      {many && <View style={styles.lapsedAll}>{continueButton}</View>}
      <Collapsible open={open} warm={warm} estimate={items.length * 54}>
        {() =>
          items.map((item) => (
            <View key={item.categoryId} style={styles.lapsedRow}>
              <CategoryIcon name={item.categoryIcon} color={item.categoryColor} square={ROW_ICON} size={18} />
              <Text style={styles.lapsedName}>{categorySentence(item.categoryName, item.parentName)}</Text>
              <Text style={styles.lapsedAmount}>{formatMoney(item.limitAmountMinor)} a month</Text>
              <Pressable
                style={withPressed(styles.continueBtn)}
                hitSlop={CONTINUE_SLOP}
                onPress={() => onContinue(item)}
                disabled={busy}
                accessibilityRole="button"
                accessibilityLabel={`Continue ${categorySentence(item.categoryName, item.parentName)} budget`}
                accessibilityState={{ disabled: busy, busy: continuingId === item.categoryId }}
              >
                <Text style={styles.continueBtnText}>
                  {continuingId === item.categoryId ? 'Continuing…' : 'Continue'}
                </Text>
              </Pressable>
            </View>
          ))
        }
      </Collapsible>
    </View>
  );
}
