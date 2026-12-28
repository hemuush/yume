import { showAlert } from '@/components/AppDialog';
import { getLoanPaymentContext, type LoanPaymentContext } from '@/db/loans';
import { errorMessage } from '@/lib/errorMessage';
import { createValueStore, useStoreValue } from '@/lib/valueStore';

export type PlanDetailKind = 'loan' | 'rule' | 'new-rule' | 'record';

/** Which of Plan's sheets are open, and for what. */
interface PlanSheetsState {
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
  const store = createValueStore(CLOSED);
  const set = (next: Partial<PlanSheetsState>) => store.set((prev) => ({ ...prev, ...next }));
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
    get: store.get,
    subscribe: store.subscribe,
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
        else showAlert('Nothing to pay', 'This loan has no EMI due right now.');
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
  return useStoreValue(sheets);
}
