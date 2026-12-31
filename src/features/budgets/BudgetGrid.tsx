import { useMemo } from 'react';
import { View, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { SCREEN } from '@/components/screenStyles';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';
import { useStacked } from '@/hooks/useStacked';
import { useToday } from '@/hooks/useToday';
import type { BudgetProgress } from '@/db/budgets';
import { BudgetTile } from './BudgetTile';
import { monthDayInfo } from './budgetsOverview';
import { AMOUNT_WIDTH, orderBudgets } from './budgetRowState';

/**
 * The month's budgets as rows in one card: over its limit first, then ahead of the even pace, then the rest. Today's
 * date is named over the line that runs down the rows. A new budget starts from the header's "+ Add".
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
  const stacked = useStacked();
  const ordered = useMemo(() => orderBudgets(budgets, today), [budgets, today]);
  const { day, daysInMonth } = monthDayInfo(today);
  const current = budgets.some((b) => b.budget.periodMonth === today.slice(0, 7));
  const nameCounts = new Map<string, number>();
  for (const { categoryName } of budgets) {
    const name = categoryName.toLowerCase();
    nameCounts.set(name, (nameCounts.get(name) ?? 0) + 1);
  }
  return (
    <View style={styles.wrap}>
      {current && (
        <View
          style={[styles.todayRow, !stacked && styles.todayClear]}
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
        >
          <View style={styles.todayTrack}>
            <View style={[styles.todayMark, { left: `${(day / daysInMonth) * 100}%` }]}>
              <Text style={styles.todayText} numberOfLines={1}>{`today · ${day}`}</Text>
            </View>
          </View>
        </View>
      )}
      <View style={styles.card}>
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
    wrap: { marginTop: 6 },
    todayRow: { marginHorizontal: SCREEN.gutter, marginBottom: 3 },
    todayClear: { paddingRight: AMOUNT_WIDTH },
    todayTrack: { minHeight: 18 },
    todayMark: { position: 'absolute', width: 90, marginLeft: -45, alignItems: 'center' },
    todayText: {
      overflow: 'hidden',
      paddingHorizontal: 7,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.colors.home.control,
      fontFamily: theme.font.bodyBold,
      fontSize: 11,
      color: theme.colors.textSecondary,
    },
    card: {
      marginHorizontal: SCREEN.gutter,
      borderRadius: theme.radius.xl,
      overflow: 'hidden',
      borderWidth: StyleSheet.hairlineWidth * 2,
      borderColor: theme.colors.home.edge,
      backgroundColor: theme.colors.home.surface,
    },
  })
);
