import { memo, useMemo } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { SegmentedControl } from '@/components/SegmentedControl';
import { EmptyState } from '@/components/EmptyState';
import { CardRowsSkeleton } from '@/features/home/HomeSkeleton';
import { Amount } from '@/components/Amount';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import type { AccountBreakdownItem, CategoryBreakdownItem, PeriodComparison } from '@/db/reports';
import { isCustomWindow, previousPeriodLabel, type ReportWindow } from '@/lib/period';
import { withPressed } from '@/lib/pressed';
import { roundedMinor } from '@/lib/round';
import { formatMoney } from '@/lib/money';
import type { Category, DateRange } from '@/types';

import { CategoryList } from './CategoryList';
import { ComparisonNote, FlowSwitch, ExpenseLabelsButton } from './ReportControls';
import { ExpenseLabelsReport } from './ExpenseLabelsReport';
import { dayMonth } from '@/lib/dateLabels';
import { accountRows, categoryChanges, categoryDeltas } from './reportsInsights';
import type { CategoryGroup } from './useReportDetails';
import { styles } from './reports.styles';

// Each section compares its props by identity; the tab hands them values that keep theirs until what is in them changes.

const List = memo(CategoryList);

const NO_DELTAS = new Map<string, number | null>();

/**
 * Reports' "Breakdown": where the period's spending (or income) went, by category or by account, as a list
 * (spending: bills apart from everyday) whose rows open to their subcategories. It compares its props by identity, so picking a row or the subcategories
 * arriving redraws the list, not the page.
 */
export const BreakdownTab = memo(function BreakdownTab({
  cursor,
  range,
  periodName,
  custom,
  today,
  flow,
  group,
  current,
  previous,
  catById,
  startingBalanceNames,
  selectedCat,
  selectedAccount,
  expanded,
  split,
  splitError,
  accounts,
  accountsKey,
  accountsError,
  labelsOpen,
  onGroup,
  onFlow,
  onOpenLabels,
  onCloseLabels,
  onToggleExpanded,
  onSelectCategory,
  onSelectAccount,
  onRetrySplit,
  onOpenCategory,
}: {
  cursor: ReportWindow;
  range: DateRange;
  periodName: string;
  custom: boolean;
  /** Today's date (ISO). */
  today: string;
  flow: 'expense' | 'income';
  group: CategoryGroup;
  current: PeriodComparison['current'];
  previous: PeriodComparison['previous'];
  catById: Map<string, Category>;
  startingBalanceNames: string[];
  selectedCat: string | null;
  selectedAccount: string | null;
  /** The list shows every row, not the first few. */
  expanded: boolean;
  /** The picked category's subcategories; null while they load. */
  split: { id: string; items: CategoryBreakdownItem[] } | null;
  splitError: string | undefined;
  accounts: { key: string; items: AccountBreakdownItem[] } | null;
  accountsKey: string;
  accountsError: string | undefined;
  labelsOpen: boolean;
  onGroup: (group: CategoryGroup) => void;
  onFlow: (flow: 'expense' | 'income') => void;
  onOpenLabels: () => void;
  onCloseLabels: () => void;
  onToggleExpanded: () => void;
  onSelectCategory: (category: CategoryBreakdownItem) => void;
  onSelectAccount: (account: CategoryBreakdownItem) => void;
  onRetrySplit: () => void;
  onOpenCategory: (category: CategoryBreakdownItem) => void;
}) {
  const income = flow === 'income';
  const shownBreakdown = income ? current.incomeBreakdown : current.categoryBreakdown;
  // The rows' own sum, not the period's spending: a category whose refunds outweigh its spending has no row
  // but still lowers that total, and the rows (whose rounded amounts and shares are made to add up to this)
  // would each be shaved to fit.
  const shownTotal = useMemo(
    () => roundedMinor(shownBreakdown.reduce((sum, c) => sum + c.totalMinor, 0)),
    [shownBreakdown]
  );
  const deltas = useMemo(
    () =>
      income
        ? categoryDeltas(current.incomeBreakdown, previous.incomeBreakdown)
        : categoryDeltas(current.categoryBreakdown, previous.categoryBreakdown),
    [income, current, previous]
  );
  // A starting balance logged as income, making up over half of it: worth tidying.
  const changes = useMemo(
    () =>
      income
        ? categoryChanges(current.incomeBreakdown, previous.incomeBreakdown)
        : categoryChanges(current.categoryBreakdown, previous.categoryBreakdown),
    [income, current, previous]
  );
  const startingHeavy = income
    ? current.incomeBreakdown.find(
        (c) => startingBalanceNames.includes(c.name) && c.totalMinor * 2 > current.incomeMinor
      )
    : undefined;
  // By account: the same bar and rows, one per account; an opened account lists its top categories.
  const accountItems = accounts?.key === accountsKey ? accounts.items : null;
  const byAccount = group === 'account';
  // The rows do not add up to the period's spending when a refund outweighs a category: say so, so this total and the
  // Overview figure can be read together.

  const accountBreakdown = useMemo(() => (accountItems ? accountRows(accountItems) : []), [accountItems]);
  const accountTotal = useMemo(
    () => roundedMinor(accountBreakdown.reduce((sum, a) => sum + a.totalMinor, 0)),
    [accountBreakdown]
  );
  const visibleTotal = byAccount ? accountTotal : shownTotal;
  const net = roundedMinor(current.expenseMinor);
  const excess = income ? 0 : roundedMinor(current.excessRefundMinor ?? 0);
  const refundedMinor = income ? 0 : visibleTotal - net + excess;
  const emptyLabel =
    excess > 0 ? 'No spending left after refunds.' : `No ${income ? 'income' : 'spending'} in ${periodName}.`;
  const accountSplit = useMemo(
    () => accountItems?.find((a) => a.accountId === selectedAccount)?.topCategories ?? [],
    [accountItems, selectedAccount]
  );
  // An account opens Activity on the month; other periods have no single Activity view to land on.
  const onPressAccount = useMemo(
    () =>
      !isCustomWindow(cursor) && cursor.granularity === 'month'
        ? (a: CategoryBreakdownItem) =>
            router.navigate(`/transactions?account=${a.categoryId}&month=${range.start.slice(0, 7)}`)
        : undefined,
    [cursor, range.start]
  );
  const iconOf = useMemo(() => (id: string) => catById.get(id)?.icon, [catById]);
  const inProgress = range.end >= today;

  const heading = (
    <View style={styles.breakdownContext}>
      <Text style={styles.sumKicker} accessibilityRole="header">
        {income ? 'Where it came from' : 'Where it went'}
      </Text>
      {(byAccount ? accountItems !== null : shownBreakdown.length > 0) && (
        <Amount
          minor={refundedMinor > 0 ? net : visibleTotal}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.65}
          style={[
            styles.breakdownAmount,
            { color: income ? theme.colors.incomeText : theme.colors.expenseText },
          ]}
        />
      )}
      {inProgress && today >= range.start && (
        <Text style={styles.stripSub}>{`${dayMonth(range.start)} to ${dayMonth(today)}`}</Text>
      )}
    </View>
  );
  return (
    <View>
      <View style={styles.sumCard}>
        <View style={styles.sumHead}>
          <FlowSwitch flow={flow} onFlow={onFlow} />
          <ExpenseLabelsButton flow={flow} onLabels={onOpenLabels} />
        </View>
        <SegmentedControl<CategoryGroup>
          ledgerStyle
          options={[
            { label: 'Categories', value: 'category' },
            { label: 'Accounts', value: 'account' },
          ]}
          value={group}
          onChange={onGroup}
        />
        {!(byAccount ? accountBreakdown : shownBreakdown).length && heading}
        {refundedMinor > 0 && (!byAccount || accountItems !== null) && (
          <Text style={styles.stripSub}>
            {excess > 0
              ? `${formatMoney(refundedMinor)} net refunds from other ${byAccount ? 'accounts' : 'categories'}. Refunds exceeded spending by ${formatMoney(excess)}.`
              : `${formatMoney(visibleTotal)} shown less ${formatMoney(refundedMinor)} net refunds from other ${byAccount ? 'accounts' : 'categories'}`}
          </Text>
        )}
      </View>
      <ExpenseLabelsReport visible={labelsOpen} range={range} onClose={onCloseLabels} />
      {byAccount ? (
        accountsError ? null : accountItems === null ? (
          <CardRowsSkeleton rows={3} subtitle />
        ) : accountBreakdown.length === 0 ? (
          <EmptyState scene="chart" title={emptyLabel} />
        ) : (
          <List
            heading={heading}
            breakdown={accountBreakdown}
            spentMinor={accountTotal}
            deltas={NO_DELTAS}
            expanded={expanded}
            onToggleExpanded={onToggleExpanded}
            selectedId={selectedAccount}
            onSelect={onSelectAccount}
            split={accountSplit}
            splitCaption="Top categories"
            onOpen={onPressAccount}
            kind={flow}
          />
        )
      ) : shownBreakdown.length === 0 ? (
        <EmptyState scene="chart" title={emptyLabel} />
      ) : (
        <List
          heading={heading}
          breakdown={shownBreakdown}
          spentMinor={shownTotal}
          deltas={deltas}
          changes={changes}
          splitError={splitError}
          onRetrySplit={onRetrySplit}
          expanded={expanded}
          onToggleExpanded={onToggleExpanded}
          selectedId={selectedCat}
          onSelect={onSelectCategory}
          split={splitError ? [] : split?.id === selectedCat ? split.items : null}
          onOpen={onOpenCategory}
          kind={flow}
          iconOf={iconOf}
          grouped={!income}
        />
      )}
      {!byAccount && shownBreakdown.length > 0 && (
        <ComparisonNote
          label={
            inProgress
              ? `So far vs the same days ${custom ? 'of the period before' : cursor.granularity === 'year' ? 'last year' : 'last month'}`
              : `Vs ${isCustomWindow(cursor) ? 'previous period' : previousPeriodLabel(cursor)}`
          }
          partial={inProgress}
        />
      )}
      {startingHeavy && (
        <Pressable
          onPress={() => router.push('/tidy-up')}
          style={withPressed(styles.tidyNudge)}
          accessibilityRole="button"
        >
          <Text style={styles.tidyNudgeText}>
            {startingHeavy.name} is over half of this income, and looks like starting balances.{' '}
            <Text style={styles.tidyNudgeLink}>Tidy up</Text>
          </Text>
        </Pressable>
      )}
    </View>
  );
});
