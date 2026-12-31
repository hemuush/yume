import { useEffect, useState } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { CategoryIcon } from '@/components/CategoryIcon';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SCREEN, screenStyles as h } from '@/components/screenStyles';
import { SECTION_GAP, SECTION_TITLE } from '@/constants/textStyles';
import { theme } from '@/constants/theme';
import { listBudgetSuggestions, type BudgetSuggestion } from '@/db/budgetSuggestions';
import type { LapsedBudget } from '@/db/budgets';
import { formatMoney, formatMoneyExact } from '@/lib/money';
import { withPressed } from '@/lib/pressed';
import { ProgressRule } from '@/features/shared/ProgressRule';
import { ROW_GAP, ROW_ICON } from '@/features/shared/rowMetrics';
import { SoftLight } from '@/components/SoftLight';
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
        <SoftLight />
        <Text accessibilityRole="header" style={styles.title}>
          No budgets yet
        </Text>
        <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          {EXAMPLES.map((pct) => (
            <ProgressRule
              key={pct}
              animKey={`budget-example:${pct}`}
              pct={pct}
              today={EXAMPLE_TODAY}
              style={styles.example}
            />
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
              <View key={item.categoryId} style={styles.row}>
                {index > 0 && <View style={[h.rowRule, styles.rule]} />}
                <CategoryIcon
                  name={item.categoryIcon}
                  color={item.categoryColor}
                  square={ROW_ICON}
                  size={18}
                />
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
    card: { marginHorizontal: SCREEN.gutter },
    intro: { marginTop: theme.layout.screenTopGap, paddingVertical: 28, paddingHorizontal: 24, gap: 8 },
    title: {
      fontFamily: theme.font.bodyBold,
      fontSize: 17,
      lineHeight: 24,
      textAlign: 'center',
      color: theme.colors.textPrimary,
    },
    example: { marginVertical: 12 },
    hint: {
      fontFamily: theme.font.body,
      fontSize: 13,
      lineHeight: 19,
      textAlign: 'center',
      color: theme.colors.textSecondary,
    },
    heading: {
      ...SECTION_TITLE,
      marginHorizontal: SCREEN.gutter,
      marginTop: SECTION_GAP.top,
      marginBottom: SECTION_GAP.bottom,
    },
    row: { flexDirection: 'row', alignItems: 'center', gap: ROW_GAP, minHeight: 54 },
    // Past the icon and its gap (16, tightened to 13.5).
    rule: { left: ROW_ICON + 13.5 },
    names: { flex: 1, minWidth: 0, paddingVertical: 8 },
    name: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      lineHeight: 20,
      color: theme.colors.textPrimary,
    },
    spent: { fontFamily: theme.font.body, fontSize: 11, lineHeight: 16, color: theme.colors.textSecondary },
    set: {
      minHeight: 36,
      justifyContent: 'center',
      paddingHorizontal: 14,
      borderRadius: theme.radius.pill,
      borderWidth: 1,
      borderColor: theme.colors.borderSoft,
    },
    setText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.link },
    add: { marginHorizontal: SCREEN.gutter, marginTop: 20 },
  })
);
