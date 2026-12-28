import { useMemo } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useContentWidth } from '@/components/ColumnFrame';
import { Text } from '@/components/Text';
import { SCREEN } from '@/components/screenStyles';
import { theme } from '@/constants/theme';
import { budgetPace } from '@/lib/pace';
import { withPressedTint } from '@/lib/pressed';
import { useAccent } from '@/theme/AccentContext';
import { themedStyles } from '@/theme/themedStyles';
import { useStacked } from '@/hooks/useStacked';
import type { BudgetProgress } from '@/db/budgets';
import { BudgetTile } from './BudgetTile';
import { useToday } from '@/hooks/useToday';

const GAP = 8;

/**
 * The month's budgets as two-column tiles in two groups, "Needs a look" (over its limit or ahead of the even pace)
 * then "On track", ending in a dashed "New budget" row. One group alone carries no heading; one column when the
 * phone is narrow or the text is large.
 */
export function BudgetGrid({
  budgets,
  onOpen,
  onMore,
  onAdd,
  addDisabled,
}: {
  budgets: BudgetProgress[];
  onOpen: (id: string) => void;
  onMore: (progress: BudgetProgress) => void;
  onAdd: () => void;
  addDisabled?: boolean;
}) {
  const { accent } = useAccent();
  const today = useToday();
  const stacked = useStacked();
  const width = useContentWidth();
  const { watch, ok } = useMemo(() => {
    const over: BudgetProgress[] = [];
    const ahead: BudgetProgress[] = [];
    const ok: BudgetProgress[] = [];
    for (const budget of budgets) {
      const current = budget.budget.periodMonth === today.slice(0, 7);
      if (budget.overBudget) over.push(budget);
      else if (current && budgetPace(budget.percentUsed / 100, today).state === 'ahead') ahead.push(budget);
      else ok.push(budget);
    }
    over.sort((a, b) => a.remainingMinor - b.remainingMinor);
    ahead.sort((a, b) => b.percentUsed - a.percentUsed);
    return { watch: [...over, ...ahead], ok };
  }, [budgets, today]);
  const tileWidth = stacked ? width - SCREEN.gutter * 2 : Math.floor((width - SCREEN.gutter * 2 - GAP) / 2);
  const nameCounts = new Map<string, number>();
  for (const { categoryName } of budgets) {
    const name = categoryName.toLowerCase();
    nameCounts.set(name, (nameCounts.get(name) ?? 0) + 1);
  }
  const groups = [
    { key: 'watch', title: 'Needs a look', tone: 'warn' as const, items: watch },
    { key: 'ok', title: 'On track', tone: 'ok' as const, items: ok },
  ].filter((group) => group.items.length > 0);
  return (
    <View>
      {groups.map((group) => (
        <View key={group.key}>
          {groups.length > 1 && (
            <View style={styles.head}>
              <View style={[styles.dot, group.tone === 'warn' ? styles.dotWarn : styles.dotOk]} />
              <Text
                accessibilityRole="header"
                style={[styles.headText, group.tone === 'warn' && styles.headWarn]}
              >
                {group.title}
              </Text>
            </View>
          )}
          <View style={styles.grid}>
            {group.items.map((progress) => (
              <BudgetTile
                key={progress.budget.id}
                progress={progress}
                width={tileWidth}
                showParent={(nameCounts.get(progress.categoryName.toLowerCase()) ?? 0) > 1}
                onOpen={onOpen}
                onMore={onMore}
              />
            ))}
          </View>
        </View>
      ))}
      <Pressable
        onPress={onAdd}
        disabled={addDisabled}
        style={withPressedTint(accent, styles.newRow)}
        accessibilityRole="button"
        accessibilityLabel="New budget"
      >
        <Feather name="plus" size={18} color={theme.colors.action} />
        <Text style={styles.newText}>New budget</Text>
      </Pressable>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    head: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      marginHorizontal: SCREEN.gutter + 6,
      marginTop: 20,
      marginBottom: 6,
    },
    dot: { width: 7, height: 7, borderRadius: 4 },
    dotWarn: { backgroundColor: theme.colors.warnInk },
    dotOk: { backgroundColor: theme.colors.incomeText },
    headText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.textSecondary },
    headWarn: { color: theme.colors.warnInk },
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: GAP,
      marginHorizontal: SCREEN.gutter,
      marginTop: 4,
    },
    newRow: {
      minHeight: 48,
      marginHorizontal: SCREEN.gutter,
      marginTop: 20,
      borderRadius: theme.radius.xl,
      borderWidth: 1.5,
      borderStyle: 'dashed',
      borderColor: theme.colors.home.edge,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
    },
    newText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.action },
  })
);
