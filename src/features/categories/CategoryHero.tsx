import { StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { SoftLight } from '@/components/SoftLight';
import { LimitMeter } from '@/components/LimitMeter';
import { ScaleButton } from '@/components/ScaleButton';
import { Text } from '@/components/Text';
import { SCREEN } from '@/components/screenStyles';
import { theme } from '@/constants/theme';
import { EYEBROW, FIGURE, FIGURE_LABEL, FIGURE_SUB } from '@/constants/textStyles';
import type { BudgetProgress } from '@/db/budgets';
import type { CategoryOverview } from '@/db/reports';
import { inParent } from '@/lib/categoryLabel';
import { formatMoneyDisplay } from '@/lib/money';
import { homeInk } from '@/theme/ink';
import { useStacked } from '@/hooks/useStacked';
import { themedStyles } from '@/theme/themedStyles';
import type { Category } from '@/types';

/** What is left of the limit, or how far past it. */
function budgetLine(budget: BudgetProgress): string {
  return budget.overBudget
    ? `${formatMoneyDisplay(Math.abs(budget.remainingMinor))} over`
    : `${formatMoneyDisplay(budget.remainingMinor)} left`;
}

/**
 * The top card of a category's page: the period's total beside its icon, how that compares with a usual month, this
 * month's budget when it has one, then the count, the average and the daily pace as facts.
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
  const stacked = useStacked();
  return (
    <View style={styles.card}>
      <View>
        <SoftLight />
        <Text style={styles.label}>
          {`${category.kind === 'income' ? 'Received' : 'Spent'} in ${periodName}`}
        </Text>
        <Text style={styles.figure} numberOfLines={1} adjustsFontSizeToFit>
          {formatMoneyDisplay(overview.totalMinor)}
        </Text>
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
        {compared && (
          <Text style={[styles.compared, compared.good && styles.comparedGood]}>{compared.text}</Text>
        )}
        {overview.refundMinor > 0 && (
          // What it cost is already net of refunds; this says how much came back.
          <Text style={styles.refund}>
            {formatMoneyDisplay(overview.spentMinor)} spent, {formatMoneyDisplay(overview.refundMinor)} came
            back
          </Text>
        )}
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
      </View>
      <View style={[styles.facts, stacked && styles.factsStacked]}>
        {[
          { label: overview.count === 1 ? 'Entry' : 'Entries', value: String(overview.count) },
          ...(overview.count > 1
            ? [{ label: 'Each', value: formatMoneyDisplay(overview.totalMinor / overview.count) }]
            : []),
          ...(perDayMinor != null ? [{ label: 'A day', value: formatMoneyDisplay(perDayMinor) }] : []),
        ].map((fact, i) => (
          <View
            key={fact.label}
            style={[styles.fact, stacked && styles.factStacked, i > 0 && !stacked && styles.factBeside]}
          >
            <Text style={styles.factLabel}>{fact.label}</Text>
            <Text style={styles.factValue}>{fact.value}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    card: { marginHorizontal: SCREEN.gutter, marginTop: 24 },
    label: { ...FIGURE_LABEL },
    figure: { ...FIGURE, marginTop: 4 },
    facts: { flexDirection: 'row', marginTop: 20 },
    factsStacked: { flexDirection: 'column', gap: 12 },
    fact: { flex: 1, minWidth: 0, alignItems: 'center', gap: 2, paddingHorizontal: 6 },
    factStacked: { flex: 0 },
    factBeside: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: theme.colors.borderSoft },
    factLabel: { ...EYEBROW, letterSpacing: 1.6, color: theme.colors.textSecondary },
    factValue: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 17,
      lineHeight: 24,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textPrimary,
    },
    compared: { ...FIGURE_SUB },
    comparedGood: { color: theme.colors.incomeText },
    refund: { ...FIGURE_SUB, color: theme.colors.incomeText },
    budget: { minHeight: 52, justifyContent: 'center', gap: 6, marginTop: 16 },
    budgetFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
    budgetText: { flexShrink: 1, fontFamily: theme.font.body, fontSize: 12, color: homeInk.secondary },
    budgetStrong: { fontFamily: theme.font.bodyBold, color: homeInk.text },
    budgetOver: { color: theme.colors.expenseText },
    parentPill: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'center',
      gap: 2,
      minHeight: 44,
      paddingHorizontal: 8,
      maxWidth: '100%',
    },
    parentPillText: {
      flexShrink: 1,
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      color: theme.colors.link,
    },
  })
);
