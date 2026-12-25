/** A loan's sheet on Scheduled goes when the loan does (its last EMI paid), and Undo doesn't bring the sheet back. */
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());
jest.mock('@/db/loans', () => ({ getLoanPaymentContext: jest.fn() }));
jest.mock('@/features/loans/LoanDetailModal', () => ({ LoanDetailModal: () => null }));
jest.mock('@/features/loans/PayInstallmentSheet', () => ({ PayInstallmentSheet: () => null }));
jest.mock('@/features/recurring/RuleModal', () => ({ RuleModal: () => null }));

import { LoanDetailModal } from '@/features/loans/LoanDetailModal';
import type { Loan } from '@/types';
import type { PlanData } from './planData';
import { PlanSheets } from './PlanSheets';
import { createPlanSheets } from './planSheetsStore';

const planWith = (status: Loan['status']) =>
  ({
    loanDetails: [{ id: 'l1', status, direction: 'borrowed', assetLabel: null }],
    ruleDetails: [],
    accounts: [],
    categories: [],
    balances: {},
    loans: { rows: [] },
    budgetDetails: [],
    personDetails: [],
    goals: [],
  }) as unknown as PlanData;

it('closes a loan’s sheet once the loan is paid off', () => {
  const sheets = createPlanSheets();
  sheets.openDetail('loan', 'l1');
  const page = (status: Loan['status']) => (
    <PlanSheets
      sheets={sheets}
      data={planWith(status)}
      collectionsReady
      hideAmounts={false}
      reload={jest.fn()}
    />
  );
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(page('active'));
  });
  expect(tree.root.findAllByType(LoanDetailModal)).toHaveLength(1);
  act(() => tree.update(page('closed')));
  expect(sheets.get().detail).toBeNull();
  act(() => tree.update(page('active')));
  expect(tree.root.findAllByType(LoanDetailModal)).toHaveLength(0);
  act(() => tree.unmount());
});
