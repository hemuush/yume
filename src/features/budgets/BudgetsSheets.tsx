import { memo, useEffect, useMemo } from 'react';
import { router } from 'expo-router';
import { ActionSheet, type ActionSheetItem } from '@/components/ActionSheet';
import type { BudgetProgress } from '@/db/budgets';
import { getCachedCurrency } from '@/db/settings';
import type { MonthlySpend } from '@/db/budgetHistory';
import { categorySentence } from '@/lib/categoryLabel';
import type { Account, Category } from '@/types';
import { AddBudgetModal } from './AddBudgetModal';
import { BudgetDetailModal } from './BudgetDetailModal';
import { CoverBudgetSheet, type CoverMove } from './CoverBudgetSheet';
import { budgetCategories } from './budgetCategories';
import { monthsBefore, monthTotals } from './budgetHistory';
import { useBudgetsSheets, type BudgetsSheets as BudgetsSheetsStore } from './budgetsSheetsStore';

/**
 * The sheets the Budgets page opens: a budget's detail, the form to add one or change a limit, and the "Edit limit /
 * Delete" menu. Which is open lives in `sheets`, so the page behind does not redraw when one opens or closes.
 */
export const BudgetsSheets = memo(function BudgetsSheets({
  sheets,
  budgets,
  categories,
  accounts,
  hideAmounts,
  ready,
  reload,
  onDelete,
  onMoved,
  spend,
  usual,
  canCover,
  today,
}: {
  sheets: BudgetsSheetsStore;
  budgets: BudgetProgress[];
  categories: Category[];
  accounts: Account[];
  hideAmounts: boolean;
  /** The page has its budgets (so a detail whose budget is gone can be put away). */
  ready: boolean;
  /** Reloads the page in place after something was saved or deleted in a sheet. */
  reload: () => Promise<void>;
  onDelete: (progress: BudgetProgress) => void;
  /** One budget covered another: reload, and offer to undo it. */
  onMoved: (move: CoverMove) => void | Promise<void>;
  /** This month's and the three before it, for a budget's months and what a category usually costs. */
  spend: MonthlySpend[];
  usual: ReadonlyMap<string, number>;
  canCover: ReadonlySet<string>;
  today: string;
}) {
  const { detailId, form, manage, coverId } = useBudgetsSheets(sheets);
  // Every expense category, parents and subcategories alike, for AddBudgetModal's picker; see that component's comment
  // for why it isn't pre-filtered to "no budget this month".
  const expenseCategories = useMemo(
    () => budgetCategories(categories, hideAmounts),
    [categories, hideAmounts]
  );
  const budgetedIds = useMemo(() => new Set(budgets.map((b) => b.budget.categoryId)), [budgets]);
  const detail = detailId ? budgets.find((b) => b.budget.id === detailId) : undefined;
  const cover = coverId ? budgets.find((b) => b.budget.id === coverId) : undefined;
  const months = useMemo(() => {
    if (!detail) return undefined;
    const before = monthsBefore(detail.budget.periodMonth, 3);
    const totals = monthTotals(spend, detail.budget.categoryId, before);
    if (totals.every((total) => total === 0)) return undefined;
    return before.map((month, i) => ({ month, totalMinor: totals[i] }));
  }, [detail, spend]);
  useEffect(() => {
    if (ready && detailId && !detail) sheets.closeDetail();
  }, [ready, detailId, detail, sheets]);

  const manageItems = useMemo<ActionSheetItem[]>(
    () =>
      manage
        ? [
            {
              key: 'edit',
              label: 'Edit limit',
              icon: 'edit-2',
              onPress: () => sheets.openForm(manage),
            },
            {
              key: 'delete',
              label: 'Delete',
              icon: 'trash-2',
              destructive: true,
              onPress: () => onDelete(manage),
            },
          ]
        : [],
    [manage, sheets, onDelete]
  );

  return (
    <>
      <AddBudgetModal
        visible={form !== null}
        editing={form?.editing ?? null}
        categories={expenseCategories}
        budgetedCategoryIds={budgetedIds}
        startCategoryId={form?.categoryId}
        usual={usual}
        onClose={sheets.closeForm}
        onSaved={async () => {
          sheets.closeForm();
          await reload();
        }}
      />
      {detail && (
        <BudgetDetailModal
          key={detail.budget.id}
          progress={detail}
          categories={categories}
          accounts={accounts}
          currency={getCachedCurrency()}
          onClose={sheets.closeDetail}
          onMore={() => sheets.openManage(detail)}
          onCover={canCover.has(detail.budget.id) ? () => sheets.openCover(detail.budget.id) : undefined}
          onSeeAll={() => {
            sheets.closeDetail();
            router.push({ pathname: '/category/[id]', params: { id: detail.budget.categoryId } });
          }}
          months={months}
          onChanged={reload}
        />
      )}
      {cover && (
        <CoverBudgetSheet
          key={`cover:${cover.budget.id}`}
          progress={cover}
          budgets={budgets}
          today={today}
          onClose={sheets.closeCover}
          onMoved={async (move) => {
            sheets.closeCover();
            await onMoved(move);
          }}
        />
      )}
      <ActionSheet
        visible={!!manage}
        onClose={sheets.closeManage}
        title={manage ? categorySentence(manage.categoryName, manage.parentName) : undefined}
        items={manageItems}
      />
    </>
  );
});
