import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Feather from '@expo/vector-icons/Feather';
import { CategoryIcon } from '@/components/CategoryIcon';
import { LimitMeter } from '@/components/LimitMeter';
import { ScaleButton } from '@/components/ScaleButton';
import { SummaryFacts } from '@/components/SummaryCard';
import { Text } from '@/components/Text';
import { SCREEN } from '@/components/screenStyles';
import { theme } from '@/constants/theme';
import type { BudgetProgress } from '@/db/budgets';
import type { CategoryOverview } from '@/db/reports';
import { inParent } from '@/lib/categoryLabel';
import { formatMoneyDisplay } from '@/lib/money';
import { homeInk } from '@/theme/ink';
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
  return (
    <View style={styles.card}>
      <LinearGradient colors={[homeInk.panelTop, homeInk.panelBottom]} style={styles.top}>
        <View style={styles.lead}>
          <CategoryIcon name={category.icon} color={category.color} square={48} size={22} round />
          <View style={styles.copy}>
            <Text style={styles.label}>
              {`${category.kind === 'income' ? 'Received' : 'Spent'} in ${periodName}`}
            </Text>
            <Text style={styles.figure} numberOfLines={1} adjustsFontSizeToFit>
              {formatMoneyDisplay(overview.totalMinor)}
            </Text>
          </View>
        </View>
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
            <Feather name="chevron-right" size={13} color={theme.colors.textMuted} />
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
      </LinearGradient>
      <View style={styles.facts}>
        <SummaryFacts
          facts={[
            { label: overview.count === 1 ? 'Entry' : 'Entries', value: String(overview.count) },
            ...(overview.count > 1
              ? [{ label: 'Each', value: formatMoneyDisplay(overview.totalMinor / overview.count) }]
              : []),
            ...(perDayMinor != null ? [{ label: 'A day', value: formatMoneyDisplay(perDayMinor) }] : []),
          ]}
        />
      </View>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    card: {
      marginHorizontal: SCREEN.gutter,
      marginTop: theme.layout.screenTopGap,
      borderRadius: theme.radius.xl,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      backgroundColor: theme.colors.home.surface,
      overflow: 'hidden',
      ...theme.shadow.card,
    },
    top: { paddingHorizontal: 14, paddingVertical: 14, gap: 6 },
    lead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    copy: { flex: 1, minWidth: 0 },
    label: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: homeInk.secondary },
    figure: {
      fontFamily: theme.font.bodyBold,
      fontSize: 28,
      lineHeight: 34,
      letterSpacing: -1,
      color: homeInk.text,
      fontVariant: ['tabular-nums'],
    },
    facts: { paddingHorizontal: 12, paddingBottom: 8 },
    compared: { fontFamily: theme.font.bodyBold, fontSize: 13, color: homeInk.secondary },
    comparedGood: { color: theme.colors.incomeText },
    refund: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.incomeText },
    budget: { minHeight: 44, justifyContent: 'center', gap: 4 },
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
      paddingLeft: 12,
      paddingRight: 8,
      borderRadius: theme.radius.pill,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.borderSoft,
      backgroundColor: theme.colors.surface,
      maxWidth: '100%',
    },
    parentPillText: {
      flexShrink: 1,
      fontFamily: theme.font.bodyMedium,
      fontSize: 12,
      color: theme.colors.textSecondary,
    },
  })
);
