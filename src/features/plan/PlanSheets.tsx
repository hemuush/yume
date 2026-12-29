import { useEffect, useMemo } from 'react';
import { LoanDetailModal } from '@/features/loans/LoanDetailModal';
import { PayInstallmentSheet } from '@/features/loans/PayInstallmentSheet';
import { loanHues } from '@/features/loans/loanIdentity';
import { RuleModal } from '@/features/recurring/RuleModal';
import { NextOccurrenceSheet } from '@/features/recurring/NextOccurrenceSheet';
import { savingsAccountIdsOf } from '@/lib/account';
import { isSavingsEntry } from '@/lib/privateSummary';
import type { PlanData } from './planData';
import { usePlanSheets, type PlanSheets as PlanSheetsStore } from './planSheetsStore';

/**
 * The sheets Scheduled opens: a loan's detail, a recurring rule's form (or a new one's) and an installment being paid.
 * Which is open lives in `sheets`, so the page behind does not redraw when one opens or closes. `data` is null while the
 * page's figures are for the other privacy setting: nothing that shows them opens then.
 */
export function PlanSheets({
  sheets,
  data,
  reload,
}: {
  sheets: PlanSheetsStore;
  data: PlanData | null;
  /** Reloads Plan in place after something was saved or deleted in a sheet. */
  reload: () => Promise<void>;
}) {
  const { detail, paying } = usePlanSheets(sheets);
  const refresh = () => void reload();
  const hues = useMemo(() => loanHues(data?.loanDetails ?? []), [data?.loanDetails]);
  const selectedLoan =
    detail?.kind === 'loan'
      ? data?.loanDetails.find((l) => l.id === detail.id && l.status !== 'closed')
      : undefined;
  const ruleWanted = detail?.kind === 'rule' || detail?.kind === 'record';
  const selectedRule = ruleWanted ? data?.ruleDetails.find((r) => r.id === detail.id) : undefined;
  // A rule or a loan that is gone (deleted, or paid off) takes its sheet with it, so Undo doesn't reopen it.
  useEffect(() => {
    if (data && ((ruleWanted && !selectedRule) || (detail?.kind === 'loan' && !selectedLoan))) {
      sheets.closeDetail();
    }
  }, [detail, data, ruleWanted, selectedRule, selectedLoan, sheets]);

  return (
    <>
      {selectedLoan && data && (
        <LoanDetailModal
          key={selectedLoan.id}
          loan={selectedLoan}
          hue={hues[selectedLoan.id]}
          onClose={sheets.closeDetail}
          onChanged={refresh}
        />
      )}
      {selectedRule && detail?.kind === 'record' && (
        <NextOccurrenceSheet
          key={selectedRule.id}
          rule={selectedRule}
          sensitive={
            !!data &&
            isSavingsEntry(
              selectedRule,
              new Map(data.categories.map((c) => [c.id, c])),
              savingsAccountIdsOf(data.accounts)
            )
          }
          initialAction="confirm"
          backLabel="Close"
          onClose={sheets.closeDetail}
          onSaved={() => {
            sheets.closeDetail();
            refresh();
          }}
        />
      )}
      {((selectedRule && detail?.kind === 'rule') || detail?.kind === 'new-rule') && data && (
        <RuleModal
          key={selectedRule?.id ?? 'new-rule'}
          visible
          editing={selectedRule ?? null}
          accounts={data.accounts}
          categories={data.categories}
          onClose={sheets.closeDetail}
          onSaved={() => {
            sheets.closeDetail();
            refresh();
          }}
          onDeleted={() => {
            sheets.closeDetail();
            refresh();
          }}
        />
      )}
      {paying && (
        <PayInstallmentSheet
          installment={paying.installment}
          direction={paying.direction}
          account={paying.account}
          accounts={paying.accounts}
          categoryId={paying.categoryId}
          feeCategoryId={paying.feeCategoryId}
          linkedAccountMissing={paying.linkedAccountMissing}
          balanceMinor={paying.account ? data?.balances[paying.account.id] : undefined}
          onClose={sheets.closePaying}
          onPaid={reload}
        />
      )}
    </>
  );
}
