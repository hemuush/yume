import { memo, useEffect, useMemo } from 'react';
import { ActionSheet, type ActionSheetItem } from '@/components/ActionSheet';
import { showAlert } from '@/components/AppDialog';
import type { BudgetProgress } from '@/db/budgets';
import { getCachedCurrency } from '@/db/settings';
import { categorySentence } from '@/lib/categoryLabel';
import type { Account, Category } from '@/types';
import { AddBudgetModal } from './AddBudgetModal';
import { BudgetDetailModal } from './BudgetDetailModal';
import { budgetCategories } from './budgetCategories';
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
}) {
  const { detailId, form, manage } = useBudgetsSheets(sheets);
  // Every expense category, parents and subcategories alike, for AddBudgetModal's picker; see that component's comment
  // for why it isn't pre-filtered to "no budget this month".
  const expenseCategories = useMemo(
    () => budgetCategories(categories, hideAmounts),
    [categories, hideAmounts]
  );
  const budgetedIds = useMemo(() => new Set(budgets.map((b) => b.budget.categoryId)), [budgets]);
  const detail = detailId ? budgets.find((b) => b.budget.id === detailId) : undefined;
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
              onPress: () =>
                showAlert(
                  `Delete the ${categorySentence(manage.categoryName, manage.parentName)} budget?`,
                  'Your entries stay. You can undo this right after.',
                  [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Delete', style: 'destructive', onPress: () => onDelete(manage) },
                  ]
                ),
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
        initialCategoryId={form?.categoryId}
        categories={expenseCategories}
        budgetedCategoryIds={budgetedIds}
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
          onChanged={reload}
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
