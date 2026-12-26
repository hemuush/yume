import { useSyncExternalStore } from 'react';
import { showAlert } from '@/components/AppDialog';
import { getLoanPaymentContext, type LoanPaymentContext } from '@/db/loans';
import { errorMessage } from '@/lib/errorMessage';

export type PlanDetailKind = 'loan' | 'rule' | 'new-rule' | 'record';

/** Which of Plan's sheets are open, and for what. */
export interface PlanSheetsState {
  /** A loan's or a rule's detail, the form to add a rule, or a rule's due run being recorded. */
  detail: { kind: PlanDetailKind; id: string } | null;
  /** The EMI being paid from Coming up, with the account and category it goes on. */
  paying: LoanPaymentContext | null;
}

const CLOSED: PlanSheetsState = {
  detail: null,
  paying: null,
};

/**
 * Plan's sheets, kept outside React state: opening or closing one then redraws the sheets alone, not the whole page behind
 * them. One thing is open at a time, a detail or a payment: opening one puts the other away, and a payment lookup
 * still in flight never covers a detail opened after it.
 */
export function createPlanSheets() {
  let state = CLOSED;
  const listeners = new Set<() => void>();
  const set = (next: Partial<PlanSheetsState>) => {
    state = { ...state, ...next };
    listeners.forEach((listener) => listener());
  };
  let ticket = 0;
  let paymentBusy = false;
  const cancelPayment = () => {
    ticket++;
    paymentBusy = false;
  };
  const openDetail = (kind: PlanDetailKind, id: string) => {
    cancelPayment();
    set({ paying: null, detail: { kind, id } });
  };
  return {
    get: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    openDetail,
    closeDetail: () => set({ detail: null }),
    /** Opens the payment sheet for a loan's due installment, once the account and category it goes on are known. */
    payEmi: async (loanId: string) => {
      if (paymentBusy) return;
      paymentBusy = true;
      const mine = ++ticket;
      set({ detail: null });
      try {
        const context = await getLoanPaymentContext(loanId);
        if (mine !== ticket) return;
        if (context) set({ paying: context });
        else showAlert('Nothing to pay', 'This loan has no instalment due right now.');
      } catch (e) {
        if (mine === ticket) showAlert('Couldn’t open the payment', errorMessage(e));
      } finally {
        if (mine === ticket) paymentBusy = false;
      }
    },
    closePaying: () => set({ paying: null }),
    /** A payment lookup still in flight is dropped (leaving the page). */
    cancelPayment,
  };
}

export type PlanSheets = ReturnType<typeof createPlanSheets>;

export function usePlanSheets(sheets: PlanSheets): PlanSheetsState {
  return useSyncExternalStore(sheets.subscribe, sheets.get);
}
