import type { BudgetProgress } from '@/db/budgets';
import { createBudgetsSheets } from './budgetsSheetsStore';

const progress = (id: string) => ({ budget: { id } }) as BudgetProgress;

describe('the Budgets page sheets', () => {
  it('starts with everything closed', () => {
    expect(createBudgetsSheets().get()).toEqual({ detailId: null, form: null, manage: null });
  });

  it('opens and closes a budget’s detail', () => {
    const sheets = createBudgetsSheets();
    sheets.openDetail('b1');
    expect(sheets.get().detailId).toBe('b1');
    sheets.closeDetail();
    expect(sheets.get().detailId).toBeNull();
  });

  it('opens the form for a new budget, or for the limit of one', () => {
    const sheets = createBudgetsSheets();
    sheets.openForm();
    expect(sheets.get().form).toEqual({ editing: null });
    sheets.closeForm();
    const editing = progress('b1');
    sheets.openForm(editing);
    expect(sheets.get().form?.editing).toBe(editing);
    sheets.closeForm();
    expect(sheets.get().form).toBeNull();
  });

  it('opens a new budget on a given category, putting an open detail away', () => {
    const sheets = createBudgetsSheets();
    sheets.openDetail('b1');
    sheets.openNew('rent');
    expect(sheets.get()).toEqual({
      detailId: null,
      manage: null,
      form: { editing: null, categoryId: 'rent' },
    });
  });

  it('replaces the detail with the menu and opens the form from there', () => {
    const sheets = createBudgetsSheets();
    const target = progress('b1');
    sheets.openDetail('b1');
    sheets.openManage(target);
    expect(sheets.get()).toMatchObject({ detailId: null, manage: target });
    sheets.openForm(target);
    sheets.closeManage();
    expect(sheets.get()).toMatchObject({ manage: null, form: { editing: target } });
  });
});
