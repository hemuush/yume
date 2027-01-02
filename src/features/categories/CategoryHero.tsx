import { StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { LimitMeter } from '@/components/LimitMeter';
import { ScaleButton } from '@/components/ScaleButton';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { FIGURE_SUB, LINK } from '@/constants/textStyles';
import type { BudgetProgress } from '@/db/budgets';
import type { CategoryOverview } from '@/db/reports';
import { inParent } from '@/lib/categoryLabel';
import { formatMoneyDisplay } from '@/lib/money';
import { homeInk } from '@/theme/ink';
import { SplitFigure, useBesideFacts } from '@/features/shared/SplitFigure';
import { themedStyles } from '@/theme/themedStyles';
import type { Category } from '@/types';

/** What is left of the limit, or how far past it. */
function budgetLine(budget: BudgetProgress): string {
  return budget.overBudget
    ? `${formatMoneyDisplay(Math.abs(budget.remainingMinor))} over`
    : `${formatMoneyDisplay(budget.remainingMinor)} left`;
}

/**
 * The top of a category's page: the count and the average on the left; on the right the period's total with the daily
 * pace and how it compares with a usual month. This month's budget, when it has one, runs under both.
 */
export function CategoryHero({
  category,
  parent,
  overview,
  periodName,
  compared,
  perDayMinor,
  budget,
  onOpenParent,
  onOpenBudget,
}: {
  category: Category;
  /** Set on a subcategory: a link to the category it is in. */
  parent?: Category;
  overview: CategoryOverview;
  periodName: string;
  /** "₹1,200 more than usual", green when that is the good way round. */
  compared: { text: string; good: boolean } | null;
  /** Null when a daily figure says nothing (no spending, a loan's EMI). */
  perDayMinor: number | null;
  budget: BudgetProgress | null;
  onOpenParent: () => void;
  onOpenBudget: () => void;
}) {
  const beside = useBesideFacts(true);
  return (
    <SplitFigure
      side={[
        { label: overview.count === 1 ? 'Entry' : 'Entries', value: String(overview.count) },
        ...(overview.count > 1
          ? [{ label: 'Each', value: formatMoneyDisplay(overview.totalMinor / overview.count) }]
          : []),
      ]}
      label={`${category.kind === 'income' ? 'Received' : 'Spent'} in ${periodName}`}
      figure={formatMoneyDisplay(overview.totalMinor)}
      sub={
        <>
          {/* A subcategory’s way up to its family. */}
          {parent && (
            <ScaleButton
              onPress={onOpenParent}
              hitSlop={8}
              style={styles.parentPill}
              accessibilityRole="link"
              accessibilityLabel={`In ${parent.name}. Open ${parent.name}`}
            >
              <Text style={styles.parentPillText} numberOfLines={1}>
                {inParent(parent.name)}
              </Text>
              <Feather name="chevron-right" size={13} color={theme.colors.link} />
            </ScaleButton>
          )}
          {perDayMinor != null && (
            <Text style={[styles.compared, beside]}>{`${formatMoneyDisplay(perDayMinor)} a day`}</Text>
          )}
          {compared && (
            <Text style={[styles.compared, beside, compared.good && styles.comparedGood]}>
              {compared.text}
            </Text>
          )}
          {overview.refundMinor > 0 && (
            <Text style={[styles.refund, beside]}>
              {formatMoneyDisplay(overview.spentMinor)} spent, {formatMoneyDisplay(overview.refundMinor)} came
              back
            </Text>
          )}
        </>
      }
    >
      {budget && (
        <ScaleButton
          onPress={onOpenBudget}
          style={styles.budget}
          accessibilityRole="button"
          accessibilityLabel={`${budgetLine(budget)} of ${formatMoneyDisplay(budget.effectiveLimitMinor)} budget. Open Budgets`}
        >
          <LimitMeter
            pct={Math.min(100, budget.percentUsed)}
            tone={budget.overBudget ? 'over' : 'ok'}
            animKey={`budget:${budget.budget.id}`}
          />
          <View style={styles.budgetFoot}>
            <Text style={styles.budgetText}>
              <Text style={[styles.budgetStrong, budget.overBudget && styles.budgetOver]}>
                {budgetLine(budget)}
              </Text>
              {` of ${formatMoneyDisplay(budget.effectiveLimitMinor)} budget`}
            </Text>
            <Feather name="chevron-right" size={14} color={homeInk.secondary} />
          </View>
        </ScaleButton>
      )}
    </SplitFigure>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    compared: { ...FIGURE_SUB },
    comparedGood: { color: theme.colors.incomeText },
    refund: { ...FIGURE_SUB, color: theme.colors.incomeText },
    budget: { minHeight: 44, justifyContent: 'center', gap: 6, marginTop: 8 },
    budgetFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
    budgetText: { flexShrink: 1, fontFamily: theme.font.body, fontSize: 12, color: homeInk.secondary },
    budgetStrong: { fontFamily: theme.font.bodyBold, color: homeInk.text },
    budgetOver: { color: theme.colors.expenseText },
    parentPill: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: 2,
      minHeight: 44,
      maxWidth: '100%',
    },
    parentPillText: { ...LINK, flexShrink: 1 },
  })
);
