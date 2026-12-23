import { useEffect, useMemo, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { ModalSheet } from '@/components/ModalSheet';
import { SheetLink } from '@/components/SheetActions';
import { SheetFlow } from '@/components/SheetFlow';
import { PrimaryButton } from '@/components/PrimaryButton';
import { RecentTransactionRow } from '@/features/home/RecentTransactionRow';
import { BudgetHero } from './BudgetHero';
import { BudgetMonths } from './BudgetMonths';
import { budgetForecast } from './budgetForecast';
import { AddBudgetModal } from './AddBudgetModal';
import type { BudgetProgress } from '@/db/budgets';
import { listTransactions } from '@/db/ledger';
import type { Account, Category, Transaction } from '@/types';
import { usePrivacy } from '@/theme/PrivacyContext';
import { isSavingsEntry } from '@/lib/privateSummary';
import { savingsAccountIdsOf } from '@/lib/account';
import { categorySentence, parentNameOf } from '@/lib/categoryLabel';
import { formatMoney } from '@/lib/money';
import { toLocalIsoDate } from '@/lib/date';
import { dayMonth, shortMonthYear } from '@/lib/dateLabels';
import { budgetPace } from '@/lib/pace';
import { errorMessage } from '@/lib/errorMessage';
import { modalFooterStyles as f, theme } from '@/constants/theme';
import { noBreak } from '@/lib/keepTogether';
import { themedStyles } from '@/theme/themedStyles';

/** The latest entries shown where "See all" opens the rest, and where there is nowhere to see them. */
const ENTRIES_SHOWN = 3;
const ENTRIES_READ = 8;

/** How the rest of the month looks, in a sentence. */
function outlookOf(progress: BudgetProgress, today: string): string {
  const { periodMonth, rollover } = progress.budget;
  const f = budgetForecast(progress, today);
  if (periodMonth !== today.slice(0, 7)) return rollover ? 'Monthly budget · Rolls over' : 'Monthly budget';
  const aDay = f.perDayMinor != null ? `${formatMoney(f.perDayMinor)} a day` : null;
  if (f.state === 'paid') return `Paid in full on ${dayMonth(progress.paidOn!)}.`;
  if (f.state === 'over')
    return progress.overSince ? `Over since ${dayMonth(progress.overSince)}.` : 'Over budget.';
  if (f.state === 'low') {
    if (progress.remainingMinor <= 0) return 'Nothing left for the rest of the month.';
    const lasts = f.lastsUntil
      ? `At this pace it lasts till about ${dayMonth(f.lastsUntil)}.`
      : 'Nearly out.';
    return aDay ? `${lasts} ${aDay} gets you to the end of the month.` : lasts;
  }
  return aDay ? `${aDay} until the end of the month, at most.` : 'Last day of the month.';
}

/** A budget opens for reading; changing its limit is a separate, reversible step. */
export function BudgetDetailModal({
  progress,
  categories,
  accounts,
  currency,
  onClose,
  onMore,
  onCover,
  onSeeAll,
  months,
  onChanged,
}: {
  progress: BudgetProgress;
  categories: Category[];
  accounts: Account[];
  currency: string;
  onClose: () => void;
  onMore?: () => void;
  /** Set when another budget has something to spare for this one. */
  onCover?: () => void;
  /** Opens every entry behind the budget; without it the sheet lists more of them itself. */
  onSeeAll?: () => void;
  /** What the category came to in the months before, when anything was spent in them. */
  months?: { month: string; totalMinor: number }[];
  onChanged: () => void | Promise<void>;
}) {
  const { hideAmounts } = usePrivacy();
  const [editing, setEditing] = useState(false);
  const [entries, setEntries] = useState<Transaction[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadedScope, setLoadedScope] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const categoriesById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const savingsIds = useMemo(() => savingsAccountIdsOf(accounts), [accounts]);
  const { periodMonth, categoryId } = progress.budget;
  const scope = `${categoryId}:${periodMonth}:${currency}:${hideAmounts}`;
  useEffect(() => {
    let active = true;
    setLoaded(false);
    setError(null);
    const [year, month] = periodMonth.split('-').map(Number);
    void listTransactions({
      categoryId,
      includeSubcategories: true,
      spendingOnly: true,
      currency,
      fromDate: `${periodMonth}-01`,
      toDate: `${periodMonth}-${new Date(year, month, 0).getDate()}`,
      limit: ENTRIES_READ,
    }).then(
      (rows) => {
        if (!active) return;
        setEntries(
          rows.filter(
            (tx) =>
              (tx.type === 'expense' || tx.isRefund) &&
              !(hideAmounts && isSavingsEntry(tx, categoriesById, savingsIds))
          )
        );
        setLoadedScope(scope);
        setLoaded(true);
      },
      (e) => {
        if (active) setError(errorMessage(e));
      }
    );
    return () => {
      active = false;
    };
  }, [
    scope,
    categoryId,
    periodMonth,
    currency,
    hideAmounts,
    categoriesById,
    savingsIds,
    progress.spentMinor,
    retry,
  ]);
  const visibleEntries = entries.filter(
    (tx) => !(hideAmounts && isSavingsEntry(tx, categoriesById, savingsIds))
  );
  const shownEntries = visibleEntries.slice(0, onSeeAll ? ENTRIES_SHOWN : ENTRIES_READ);
  // Every entry of the month, not only the ones read for this list.
  const entryCount = Math.max(progress.entryCount ?? 0, visibleEntries.length);
  const today = toLocalIsoDate(new Date());
  const pace = periodMonth === today.slice(0, 7) ? budgetPace(progress.percentUsed / 100, today) : null;
  return (
    <SheetFlow>
      <ModalSheet
        flowPage
        visible={!editing}
        title={categorySentence(progress.categoryName, progress.parentName)}
        onClose={onClose}
        footer={
          <View style={f.footerRow}>
            {onCover && <PrimaryButton style={f.footerBtn} title="Cover from another" onPress={onCover} />}
            <PrimaryButton
              style={f.footerBtn}
              title="Edit limit"
              variant="secondary"
              onPress={() => setEditing(true)}
            />
          </View>
        }
      >
        <BudgetHero
          hue={progress.categoryColor}
          icon={progress.categoryIcon}
          kicker={`${
            progress.overBudget
              ? 'Over budget'
              : periodMonth === today.slice(0, 7)
                ? 'Remaining this month'
                : 'Remaining for this month'
          } · ${noBreak(shortMonthYear(`${periodMonth}-01`))}`}
          remaining={`${formatMoney(Math.abs(progress.remainingMinor), currency)} ${progress.overBudget ? 'over' : 'left'}`}
          over={progress.overBudget}
          pct={Math.min(100, Math.max(0, progress.percentUsed))}
          tone={
            progress.overBudget ? 'over' : budgetForecast(progress, today).state === 'low' ? 'near' : 'ok'
          }
          marker={pace ? pace.expectedFraction * 100 : undefined}
          animKey={`budget-detail:${progress.budget.id}`}
          spent={formatMoney(progress.spentMinor, currency)}
          limit={formatMoney(progress.effectiveLimitMinor, currency)}
          extra={
            progress.effectiveLimitMinor > progress.budget.limitAmountMinor
              ? `with ${formatMoney(progress.effectiveLimitMinor - progress.budget.limitAmountMinor, currency)} rolled over`
              : undefined
          }
          outlook={outlookOf(progress, today)}
        />
        {months && (
          <BudgetMonths
            months={[...months, { month: periodMonth, totalMinor: progress.spentMinor }]}
            color={progress.categoryColor}
            limitMinor={progress.effectiveLimitMinor}
          />
        )}
        <View style={styles.headingRow}>
          <Text style={styles.heading}>Recent entries</Text>
          {loaded && loadedScope === scope && visibleEntries.length > 0 && (
            <Text style={styles.count}>{entryCount} this month</Text>
          )}
        </View>
        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.caption}>Couldn’t load recent entries: {error}</Text>
            <PrimaryButton title="Retry" compact variant="secondary" onPress={() => setRetry((v) => v + 1)} />
          </View>
        ) : !loaded || loadedScope !== scope ? (
          <Text style={styles.caption}>Loading entries…</Text>
        ) : visibleEntries.length === 0 ? (
          <Text style={styles.caption}>No visible spending entries this month.</Text>
        ) : (
          <View style={styles.entries}>
            {shownEntries.map((tx, index) => (
              <RecentTransactionRow
                key={tx.id}
                tx={tx}
                category={tx.categoryId ? categoriesById.get(tx.categoryId) : undefined}
                parentName={parentNameOf(tx.categoryId, categoriesById)}
                accountName={accounts.find((a) => a.id === tx.accountId)?.name}
                toAccountName={undefined}
                divider={index > 0}
                omitCategory
                dense
                currency={currency}
              />
            ))}
          </View>
        )}
        {onSeeAll && loaded && entryCount > shownEntries.length && shownEntries.length > 0 && (
          <SheetLink label={`See all ${entryCount} entries`} danger={false} onPress={onSeeAll} />
        )}
        {onMore && <SheetLink label="More options" danger={false} onPress={onMore} />}
      </ModalSheet>
      {editing && (
        <AddBudgetModal
          visible
          editing={progress}
          categories={categories}
          backLabel="Back to budget overview"
          onClose={() => setEditing(false)}
          onSaved={async () => {
            setEditing(false);
            await onChanged();
          }}
        />
      )}
    </SheetFlow>
  );
}
const styles = themedStyles(() =>
  StyleSheet.create({
    errorBox: { paddingVertical: 4, gap: 12, marginBottom: 8 },
    caption: { fontFamily: theme.font.body, fontSize: 13, lineHeight: 19, color: theme.colors.textSecondary },
    headingRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'baseline',
      justifyContent: 'space-between',
      gap: 8,
      marginTop: 6,
      marginBottom: 8,
      marginHorizontal: 2,
    },
    heading: { fontFamily: theme.font.roundedBold, fontSize: 15, color: theme.colors.textPrimary },
    count: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textSecondary },
    entries: { borderRadius: theme.radius.xl, backgroundColor: theme.colors.surface, overflow: 'hidden' },
  })
);
