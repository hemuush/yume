import { emitTransactionsChanged } from '@/lib/dataEvents';
import { undoTransactionEdit, updateTransaction } from '@/db/ledger';
import { formatMoneyExact } from '@/lib/money';
import { addDaysToIsoDate, daysUntilIsoDate } from '@/lib/date';
import { weekdayDayMonthMaybeYear } from '@/lib/dateLabels';
import { markJustAdded } from '@/lib/justAdded';
import { errorMessage } from '@/lib/errorMessage';
import { getSplitParts, saveSplit, undoSplitEdit } from '@/db/splits';
import type { RowSnapshot } from '@/db/undoSnapshot';
import { splitProblem, splitProblemText, toSplitParts } from '@/features/add/splitDraft';
import { persistStaged } from '@/features/add/saveEntry';
import { showAlert } from '@/components/AppDialog';
import type { Transaction } from '@/types';
import type { Staged } from '@/types/entry';
import { askFutureOnes } from '@/features/recurring/askFutureOnes';
import { askWhichAreScheduled } from '@/features/recurring/askIfScheduled';
import type { useWithdrawalAsk } from '@/features/investments/useWithdrawalAsk';
import type { createAddEntrySaveCompletion } from '@/features/add/api/createAddEntrySaveCompletion';
import type { createAddEntryStagingActions } from '@/features/add/api/createAddEntryStagingActions';
import type { useAddDraftWorkflow } from '@/features/add/hooks/useAddDraftWorkflow';
import type { useAddEntryDerived } from '@/features/add/hooks/useAddEntryDerived';
import type { useAddEntryEnvironment } from '@/features/add/hooks/useAddEntryEnvironment';
import type { useAddEntryState } from '@/features/add/hooks/useAddEntryState';

const FUTURE_DATE_CHECK_DAYS = 7;
type Input = {
  state: ReturnType<typeof useAddEntryState>;
  draft: ReturnType<typeof useAddDraftWorkflow>;
  derived: ReturnType<typeof useAddEntryDerived>;
  environment: ReturnType<typeof useAddEntryEnvironment>;
  completion: ReturnType<typeof createAddEntrySaveCompletion>;
  staging: ReturnType<typeof createAddEntryStagingActions>;
  withdrawals: ReturnType<typeof useWithdrawalAsk>;
};
export function createAddEntrySaveActions(input: Input) {
  const {
    splitParts,
    setError,
    accounts,
    categories,
    setSaving,
    editing,
    date,
    note,
    paymentMode,
    rows,
    expr,
    mountedRef,
    setRows,
    formReady,
    isLinked,
    committedRef,
    saveInFlightRef,
    editBaseline,
  } = input.state;
  const { amountMinor, recovery } = input.draft;
  const { currency, effectiveAccountId, today } = input.derived;
  const { editingId, showUndo } = input.environment;
  const { goBackAfterSave } = input.completion;
  const { formToStaged, warnIfRepeat, rememberDefaults } = input.staging;

  const onSaveSplit = async () => {
    if (!splitParts) return;
    setError(null);
    const problem = splitProblem(amountMinor, splitParts);
    if (problem) {
      const nameOf = (key: string) =>
        categories.find((c) => c.id === splitParts.find((p) => p.key === key)?.categoryId)?.name ??
        'this part';
      setError(splitProblemText(problem, splitParts, nameOf, (m) => formatMoneyExact(m, currency)));
      return;
    }
    if (!effectiveAccountId) {
      setError('Pick an account');
      return;
    }
    setSaving(true);
    // What an edit replaces, for its Undo; a new split has none.
    const replaced: RowSnapshot[] = [];
    try {
      if (!editingId) await recovery.prepareSave();
      const splitId = await saveSplit({
        splitId: editing?.splitId ?? null,
        // Splitting an ordinary entry being edited: the parts take its place.
        replacesEntryId: editing && !editing.splitId ? editing.id : null,
        accountId: effectiveAccountId,
        date,
        note: note.trim(),
        parts: toSplitParts(amountMinor, splitParts),
        paymentMode,
        ...(!editingId
          ? { afterWrite: recovery.advanceAfterWrite(null) }
          : { onReplaced: (rows: RowSnapshot[]) => void replaced.push(...rows) }),
      });
      // The lists you land back on glow the new parts, like any saved entry.
      let saved: Transaction[] | undefined;
      try {
        saved = await getSplitParts(splitId);
        markJustAdded(saved.map((p) => p.id));
      } catch {
        /* The split is saved; highlight lookup failure must never invite a second save. */
      }
      goBackAfterSave();
      if (replaced.length) showUndo('Changes saved', () => undoSplitEdit(splitId, replaced, saved));
    } catch (e) {
      if (!editingId) recovery.resumeAfterFailedSave();
      setError(errorMessage(e));
      setSaving(false);
    }
  };

  const onSaveSingleEdit = async () => {
    setError(null);
    const res = formToStaged();
    if ('error' in res) {
      setError(res.error);
      return;
    }
    const r = res.row;
    if (r.kind !== 'transaction' || !editing) return;
    setSaving(true);
    try {
      const savedEntry = await updateTransaction(editing.id, {
        type: r.type,
        accountId: r.accountId,
        toAccountId: r.toAccountId,
        categoryId: r.categoryId,
        amountMinor: r.amountMinor,
        date: r.date,
        note: r.note,
        // Turning Money back off makes it an expense again, and on makes it a refund.
        isRefund: !!r.isRefund,
        paymentMode: r.paymentMode,
      });
      markJustAdded([editing.id]);
      goBackAfterSave();
      // A price rise or a new account on a scheduled entry: the ones to come may need it too.
      const future = askFutureOnes(editing, r);
      showUndo('Changes saved', async () => {
        await undoTransactionEdit(editing, savedEntry);
        await (
          await future
        )();
      });
    } catch (e) {
      setError(errorMessage(e));
      setSaving(false);
    }
  };

  const onSaveAll = async () => {
    setError(null);
    const pending: Staged[] = [...rows];
    if (expr !== '') {
      const res = formToStaged();
      if ('error' in res) {
        setError(res.error);
        return;
      }
      if ((await warnIfRepeat(res.row)) || !mountedRef.current) return;
      pending.push(res.row);
    }
    if (pending.length === 0) {
      setError('Enter an amount');
      return;
    }

    // Money out of an investment: what is left of it is asked for, and saved with the entry.
    const answered = await input.withdrawals.askWithdrawals(pending, accounts);
    if (!answered || !mountedRef.current) return;
    // One that looks like a scheduled payment due about now: is it that one, or a separate entry?
    const asked = await askWhichAreScheduled(answered);
    if (!asked || !mountedRef.current) return;

    setSaving(true);
    let saved = 0;
    const savedIds: string[] = [];
    let prepared = false;
    try {
      await recovery.prepareSave();
      prepared = true;
      for (const r of asked) {
        const remainingRows = saved + 1 < pending.length ? rows.slice(saved + 1) : null;
        const id = await persistStaged(r, categories, recovery.advanceAfterWrite(remainingRows));
        if (id) savedIds.push(id);
        saved += 1;
      }
      // The lists you land back on glow these rows once (lib/justAdded).
      markJustAdded(savedIds);
      rememberDefaults(pending);
      goBackAfterSave();
    } catch (e) {
      recovery.resumeAfterFailedSave();
      if (!prepared) {
        setError(`Couldn’t prepare this save: ${errorMessage(e)}`);
        setSaving(false);
        return;
      }
      if (saved > 0) {
        markJustAdded(savedIds);
        emitTransactionsChanged();
      }
      // Only queued entries can have committed before a failed write. Keep the active fields editable.
      setRows(rows.slice(saved));
      setSaving(false);
      showAlert(
        saved > 0 ? 'Only some entries saved' : pending.length === 1 ? 'Entry not saved' : 'No entries saved',
        saved > 0
          ? `${saved} of ${pending.length} saved before this went wrong: ${errorMessage(e)}`
          : errorMessage(e)
      );
    }
  };

  const runSave = async (save: () => Promise<void>, dateChecked = false) => {
    if (!mountedRef.current || !formReady || isLinked || committedRef.current || saveInFlightRef.current)
      return;
    // A date well ahead is usually a typo (the wrong year), and it moves today's balances straight away.
    const pendingDates = !editing && !splitParts ? rows.map((row) => row.date) : [];
    // An unchanged date on an entry being edited was already accepted when it was saved.
    const dateUnchanged = !!editing && editBaseline !== null && editBaseline.date === date;
    if ((editing || splitParts || expr !== '') && !dateUnchanged) pendingDates.push(date);
    const futureDate = pendingDates.find((d) => d > addDaysToIsoDate(today, FUTURE_DATE_CHECK_DAYS));
    if (!dateChecked && futureDate) {
      // The year is named (a wrong year is what this check is for), and how far off the date is.
      const ahead = daysUntilIsoDate(futureDate);
      showAlert(
        `Save it for ${weekdayDayMonthMaybeYear(futureDate)}?`,
        `That’s ${ahead} ${ahead === 1 ? 'day' : 'days'} from today.`,
        [
          { text: 'Change date', style: 'cancel' },
          { text: 'Save', onPress: () => void runSave(save, true) },
        ]
      );
      return;
    }
    saveInFlightRef.current = true;
    setSaving(true);
    try {
      await save();
    } finally {
      saveInFlightRef.current = false;
      if (mountedRef.current && !committedRef.current) setSaving(false);
    }
  };
  const submit = (): void => {
    void runSave(splitParts ? onSaveSplit : editing ? onSaveSingleEdit : onSaveAll);
  };
  return { submit };
}
