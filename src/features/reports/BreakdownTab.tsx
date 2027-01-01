import { memo, useMemo } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { pushOnce } from '@/lib/pushOnce';
import { SegmentedControl } from '@/components/SegmentedControl';
import { REPORT_LIGHT, SoftLight } from '@/components/SoftLight';
import { Amount } from '@/components/Amount';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import type { AccountBreakdownItem, CategoryBreakdownItem, PeriodComparison } from '@/db/reports';
import { isCustomWindow, previousPeriodLabel, type ReportWindow } from '@/lib/period';
import { withPressed } from '@/lib/pressed';
import { roundedMinor } from '@/lib/round';
import { formatMoney } from '@/lib/money';
import type { Category, DateRange, Transaction } from '@/types';
import { CategoryList } from './CategoryList';
import { ComparisonNote, ExpenseLabelsButton } from './ReportControls';
import { ExpenseLabelsReport } from './ExpenseLabelsReport';
import { accountRows } from './reportsInsights';
import { categoryChanges, filterSpend, type SpendFilter } from './whatChanged';
import { BreakdownChips } from './SpendFilterChips';
import { CategoryDetail } from './CategoryDetail';
import type { CategoryGroup } from './useReportDetails';
import { styles } from './reports.styles';

const NO_CHANGES = new Map<string, { diffMinor: number; isNew: boolean }>();

/**
 * Reports' "Breakdown": where the period's spending (or income) went, by category or by account, as one bar and a list
 * whose rows open to their subcategories. It compares its props by identity, so a change elsewhere on the page leaves it.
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
  comparedTo,
  sameDays,
  filter,
  onFilter,
  version,
  onOpenEntry,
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
  /** What `previous` is called: "by 22 Nov", "the month before". */
  comparedTo: string;
  sameDays: boolean;
  filter: SpendFilter;
  onFilter: (filter: SpendFilter) => void;
  version: number;
  onOpenEntry: (tx: Transaction) => void;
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
  const byAccount = group === 'account';
  // Everyday or bills narrows the categories of spending only.
  const filtered = !income && !byAccount && filter !== 'all';
  const shownBreakdown = useMemo(
    () =>
      income
        ? current.incomeBreakdown
        : filtered
          ? filterSpend(current.categoryBreakdown, filter)
          : current.categoryBreakdown,
    [income, filtered, filter, current]
  );
  // The rows' own sum, not the period's spending: a category whose refunds outweigh its spending has no row
  // but still lowers that total, and the rows (whose rounded amounts and shares are made to add up to this)
  // would each be shaved to fit.
  const shownTotal = useMemo(
    () => roundedMinor(shownBreakdown.reduce((sum, c) => sum + c.totalMinor, 0)),
    [shownBreakdown]
  );
  const changes = useMemo(() => {
    const before = income ? previous.incomeBreakdown : previous.categoryBreakdown;
    // With nothing before, every row would read "new".
    if (before.length === 0) return NO_CHANGES;
    const now = income ? current.incomeBreakdown : current.categoryBreakdown;
    return new Map(
      categoryChanges(now, before).map((c) => [
        c.categoryId,
        { diffMinor: c.diffMinor, isNew: c.beforeMinor === 0 },
      ])
    );
  }, [income, current, previous]);
  const startingHeavy = income
    ? current.incomeBreakdown.find(
        (c) => startingBalanceNames.includes(c.name) && c.totalMinor * 2 > current.incomeMinor
      )
    : undefined;
  // By account: the same bar and rows, one per account; an opened account lists its top categories.
  const accountItems = accounts?.key === accountsKey ? accounts.items : null;
  const accountBreakdown = useMemo(() => (accountItems ? accountRows(accountItems) : []), [accountItems]);
  const accountTotal = useMemo(
    () => roundedMinor(accountBreakdown.reduce((sum, a) => sum + a.totalMinor, 0)),
    [accountBreakdown]
  );
  // The rows do not add up to the period's spending when a refund outweighs a category: say so, so this total and the
  // Overview figure can be read together.
  const visibleTotal = byAccount ? accountTotal : shownTotal;
  const net = roundedMinor(current.expenseMinor);
  const excess = income ? 0 : roundedMinor(current.excessRefundMinor ?? 0);
  const refundedMinor = income || filtered ? 0 : visibleTotal - net + excess;
  const emptyLabel = filtered
    ? `No ${filter === 'bills' ? 'bills' : 'everyday spending'} in ${periodName}.`
    : excess > 0
      ? 'No spending left after refunds.'
      : `No ${income ? 'income' : 'spending'} in ${periodName}.`;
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
      <SoftLight height={REPORT_LIGHT} />
      <Text style={styles.sumKicker} accessibilityRole="header">
        {income ? 'Where it came from' : 'Where it went'}
      </Text>
      {(byAccount ? accountItems !== null : shownBreakdown.length > 0) && (
        <Amount
          minor={refundedMinor > 0 ? net : visibleTotal}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.65}
          style={[styles.breakdownAmount, income && { color: theme.colors.incomeText }]}
        />
      )}
    </View>
  );
  return (
    <View>
      {heading}
      <View style={styles.sumCard}>
        <View style={styles.sumHead}>
          <View style={styles.groupTrack}>
            <SegmentedControl<CategoryGroup>
              options={[
                { label: 'Categories', value: 'category' },
                { label: 'Accounts', value: 'account' },
              ]}
              value={group}
              onChange={onGroup}
              compact
            />
          </View>
          <ExpenseLabelsButton flow={flow} onLabels={onOpenLabels} />
        </View>
        <BreakdownChips
          flow={flow}
          filter={filter}
          byAccount={byAccount}
          onFlow={onFlow}
          onFilter={onFilter}
        />
        {refundedMinor > 0 && (!byAccount || accountItems !== null) && (
          <Text style={styles.quiet}>
            {excess > 0
              ? `${formatMoney(refundedMinor)} net refunds from other ${byAccount ? 'accounts' : 'categories'}. Refunds exceeded spending by ${formatMoney(excess)}.`
              : `${formatMoney(visibleTotal)} shown less ${formatMoney(refundedMinor)} net refunds from other ${byAccount ? 'accounts' : 'categories'}`}
          </Text>
        )}
      </View>
      <ExpenseLabelsReport visible={labelsOpen} range={range} onClose={onCloseLabels} />
      {byAccount ? (
        accountsError ? null : accountItems === null ? (
          <ActivityIndicator
            accessibilityLabel="Loading accounts"
            color={theme.colors.ink}
            style={styles.daySpinner}
          />
        ) : accountBreakdown.length === 0 ? (
          <Text style={styles.empty}>{emptyLabel}</Text>
        ) : (
          <CategoryList
            breakdown={accountBreakdown}
            spentMinor={accountTotal}
            changes={NO_CHANGES}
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
        <Text style={styles.empty}>{emptyLabel}</Text>
      ) : (
        <CategoryList
          breakdown={shownBreakdown}
          spentMinor={shownTotal}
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
          comparedTo={comparedTo}
          renderDetail={(row) => (
            <CategoryDetail
              key={row.categoryId}
              categoryId={row.categoryId}
              name={row.name}
              kind={flow}
              range={range}
              version={version}
              onOpenEntry={onOpenEntry}
              onLeave={() => onSelectCategory(row)}
            />
          )}
        />
      )}
      {!byAccount && shownBreakdown.length > 0 && (
        <ComparisonNote
          label={
            sameDays
              ? `Changes vs totals ${comparedTo}`
              : inProgress
                ? `So far vs ${custom ? 'the whole previous period' : cursor.granularity === 'year' ? 'all of last year' : 'the whole month before'}`
                : `Vs ${isCustomWindow(cursor) ? 'previous period' : previousPeriodLabel(cursor)}`
          }
          sameDays={sameDays}
          partial={inProgress}
        />
      )}
      {startingHeavy && (
        <Pressable
          onPress={() => pushOnce('/tidy-up')}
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
