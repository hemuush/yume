import { useMemo } from 'react';
import { View, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { SCREEN, tile } from '@/components/screenStyles';
import { SECTION_GAP, SECTION_TITLE } from '@/constants/textStyles';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';
import { useToday } from '@/hooks/useToday';
import type { BudgetProgress } from '@/db/budgets';
import { BudgetTile } from './BudgetTile';
import { monthDayInfo } from './budgetsOverview';
import { orderBudgets } from './budgetRowState';

/**
 * The month's budgets as rows: over its limit first, then ahead of the even pace, then the rest. The heading names
 * the coral tick each row carries for today. A new budget starts from the header's "+ Add".
 */
export function BudgetGrid({
  budgets,
  onOpen,
  onMore,
}: {
  budgets: BudgetProgress[];
  onOpen: (id: string) => void;
  onMore: (progress: BudgetProgress) => void;
}) {
  const today = useToday();
  const ordered = useMemo(() => orderBudgets(budgets, today), [budgets, today]);
  const { day } = monthDayInfo(today);
  const current = budgets.some((b) => b.budget.periodMonth === today.slice(0, 7));
  const nameCounts = new Map<string, number>();
  for (const { categoryName } of budgets) {
    const name = categoryName.toLowerCase();
    nameCounts.set(name, (nameCounts.get(name) ?? 0) + 1);
  }
  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <Text style={styles.heading} accessibilityRole="header">
          This month
        </Text>
        {current && (
          <View
            style={styles.legend}
            importantForAccessibility="no-hide-descendants"
            accessibilityElementsHidden
          >
            <View style={styles.tick} />
            <Text style={styles.legendText}>{`today · ${day}`}</Text>
          </View>
        )}
      </View>
      <View style={styles.rows}>
        {ordered.map((progress, index) => (
          <BudgetTile
            key={progress.budget.id}
            progress={progress}
            index={index}
            showParent={(nameCounts.get(progress.categoryName.toLowerCase()) ?? 0) > 1}
            onOpen={onOpen}
            onMore={onMore}
          />
        ))}
      </View>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    wrap: { marginTop: SECTION_GAP.top, marginHorizontal: SCREEN.gutter },
    head: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      columnGap: 8,
      marginBottom: SECTION_GAP.bottom,
    },
    heading: SECTION_TITLE,
    rows: tile(),
    legend: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    tick: { width: 2, height: 10, borderRadius: 1, backgroundColor: theme.colors.today },
    legendText: {
      fontFamily: theme.font.body,
      fontSize: 11,
      lineHeight: 16,
      color: theme.colors.textSecondary,
      fontVariant: ['tabular-nums'],
    },
  })
);
