import { useEffect, useState } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { CategoryIcon } from '@/components/CategoryIcon';
import { EmptyState } from '@/components/EmptyState';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SCREEN, screenStyles as h } from '@/components/screenStyles';
import { SECTION_GAP, SECTION_TITLE } from '@/constants/textStyles';
import { theme } from '@/constants/theme';
import { listBudgetSuggestions, type BudgetSuggestion } from '@/db/budgetSuggestions';
import type { LapsedBudget } from '@/db/budgets';
import { formatMoney, formatMoneyExact } from '@/lib/money';
import { withPressed } from '@/lib/pressed';
import { ROW_GAP } from '@/components/rowMetrics';
import { themedStyles } from '@/theme/themedStyles';

/**
 * Budgets with nothing set and nothing to carry over: the empty page every screen has, then the categories that cost most
 * last month with a limit to start each from, and the form for any other.
 */
export function BudgetsEmpty({
  periodMonth,
  hideAmounts,
  continuingId,
  onStart,
  onAdd,
}: {
  periodMonth: string;
  hideAmounts: boolean;
  /** The category whose budget is being made. */
  continuingId: string | null;
  onStart: (item: LapsedBudget) => void;
  onAdd: () => void;
}) {
  const [suggestions, setSuggestions] = useState<BudgetSuggestion[]>([]);
  useEffect(() => {
    let active = true;
    listBudgetSuggestions(periodMonth, hideAmounts).then(
      (rows) => {
        if (active) setSuggestions(rows);
      },
      // The page still offers the form without them.
      (e) => console.warn('Budget suggestions could not be read:', e)
    );
    return () => {
      active = false;
    };
  }, [periodMonth, hideAmounts]);
  return (
    <View>
      <EmptyState scene="plan" title="No budgets yet" subtitle="Set a limit and its bar fills as you spend.">
        {suggestions.length === 0 && <PrimaryButton title="Add a budget" onPress={onAdd} />}
      </EmptyState>
      {suggestions.length > 0 && (
        <>
          <Text style={styles.heading} accessibilityRole="header">
            Start from last month
          </Text>
          <View style={h.card}>
            {suggestions.map((item, index) => (
              <View key={item.categoryId} style={styles.row}>
                {index > 0 && <View style={h.rowRule} />}
                <CategoryIcon name={item.categoryIcon} color={item.categoryColor} />
                <View style={styles.names}>
                  <Text style={styles.name}>{item.categoryName}</Text>
                  <Text style={styles.spent}>{`${formatMoneyExact(item.spentMinor)} last month`}</Text>
                </View>
                <Pressable
                  style={withPressed(h.pill)}
                  hitSlop={8}
                  disabled={continuingId !== null}
                  onPress={() => onStart(item)}
                  accessibilityRole="button"
                  accessibilityLabel={`Set a ${formatMoney(item.limitAmountMinor)} budget for ${item.categoryName}`}
                  accessibilityState={{
                    disabled: continuingId !== null,
                    busy: continuingId === item.categoryId,
                  }}
                >
                  <Text style={h.pillText}>{`Set ${formatMoney(item.limitAmountMinor)}`}</Text>
                </Pressable>
              </View>
            ))}
          </View>
          <View style={styles.add}>
            <PrimaryButton title="Add a budget" onPress={onAdd} />
          </View>
        </>
      )}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    heading: {
      ...SECTION_TITLE,
      marginHorizontal: SCREEN.gutter,
      marginTop: SECTION_GAP.top,
      marginBottom: SECTION_GAP.bottom,
    },
    row: { flexDirection: 'row', alignItems: 'center', columnGap: ROW_GAP, minHeight: 54 },
    names: { flex: 1, minWidth: 0, paddingVertical: theme.space.row },
    name: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      lineHeight: 20,
      color: theme.colors.textPrimary,
    },
    spent: { fontFamily: theme.font.body, fontSize: 11, lineHeight: 16, color: theme.colors.textSecondary },
    add: { marginHorizontal: SCREEN.gutter, marginTop: 20 },
  })
);
