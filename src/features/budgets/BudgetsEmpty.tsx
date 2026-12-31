import { useEffect, useState } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { CategoryIcon } from '@/components/CategoryIcon';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SCREEN } from '@/components/screenStyles';
import { SECTION_TITLE } from '@/constants/textStyles';
import { theme } from '@/constants/theme';
import { listBudgetSuggestions, type BudgetSuggestion } from '@/db/budgetSuggestions';
import type { LapsedBudget } from '@/db/budgets';
import { formatMoney, formatMoneyExact } from '@/lib/money';
import { withPressed } from '@/lib/pressed';
import { themedStyles } from '@/theme/themedStyles';

/** How full the two example rows are drawn, and where their line for today sits. */
const EXAMPLES = [62, 38];
const EXAMPLE_TODAY = 87;

/**
 * Budgets with nothing set and nothing to carry over: a picture of how a row fills, the categories that cost most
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
      <View style={[styles.card, styles.intro]}>
        <Text accessibilityRole="header" style={styles.title}>
          No budgets yet
        </Text>
        <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          {EXAMPLES.map((pct) => (
            <View key={pct} style={styles.example}>
              <View style={[styles.exampleFill, { width: `${pct}%` }]} />
              <View style={[styles.exampleToday, { left: `${EXAMPLE_TODAY}%` }]} />
            </View>
          ))}
        </View>
        <Text style={styles.hint}>Set a limit and its row fills as you spend.</Text>
      </View>
      {suggestions.length > 0 && (
        <>
          <Text style={styles.heading} accessibilityRole="header">
            Start from last month
          </Text>
          <View style={styles.card}>
            {suggestions.map((item, index) => (
              <View key={item.categoryId} style={[styles.row, index > 0 && styles.divider]}>
                <CategoryIcon name={item.categoryIcon} color={item.categoryColor} square={32} size={17} />
                <View style={styles.names}>
                  <Text style={styles.name}>{item.categoryName}</Text>
                  <Text style={styles.spent}>{`${formatMoneyExact(item.spentMinor)} last month`}</Text>
                </View>
                <Pressable
                  style={withPressed(styles.set)}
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
                  <Text style={styles.setText}>{`Set ${formatMoney(item.limitAmountMinor)}`}</Text>
                </Pressable>
              </View>
            ))}
          </View>
        </>
      )}
      <View style={styles.add}>
        <PrimaryButton title="Add a budget" onPress={onAdd} />
      </View>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    card: {
      marginHorizontal: SCREEN.gutter,
      borderRadius: theme.radius.xl,
      overflow: 'hidden',
      borderWidth: StyleSheet.hairlineWidth * 2,
      borderColor: theme.colors.home.edge,
      backgroundColor: theme.colors.home.surface,
    },
    intro: { marginTop: theme.layout.screenTopGap, padding: 14, gap: 8 },
    title: { fontFamily: theme.font.bodyBold, fontSize: 17, color: theme.colors.textPrimary },
    example: {
      height: 22,
      marginTop: 6,
      borderRadius: 8,
      overflow: 'hidden',
      borderWidth: 1,
      borderStyle: 'dashed',
      borderColor: theme.colors.home.edge,
    },
    exampleFill: { height: '100%', backgroundColor: theme.colors.incomeTint },
    exampleToday: {
      position: 'absolute',
      top: 0,
      bottom: 0,
      width: 1,
      backgroundColor: theme.colors.textPrimary,
      opacity: 0.3,
    },
    hint: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textSecondary },
    heading: { ...SECTION_TITLE, marginHorizontal: SCREEN.gutter, marginTop: 16, marginBottom: 8 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingHorizontal: 12 },
    divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.borderSoft },
    names: { flex: 1, minWidth: 0, paddingVertical: 8 },
    name: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.textPrimary },
    spent: { fontFamily: theme.font.body, fontSize: 11, color: theme.colors.textSecondary },
    set: {
      minHeight: 32,
      justifyContent: 'center',
      paddingHorizontal: 12,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.colors.home.control,
    },
    setText: { fontFamily: theme.font.bodyBold, fontSize: 12, color: theme.colors.textPrimary },
    add: { marginHorizontal: SCREEN.gutter, marginTop: 14 },
  })
);
