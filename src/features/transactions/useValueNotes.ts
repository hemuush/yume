import { useEffect, useMemo, useState } from 'react';
import { listValuationEvents } from '@/db/valuations';
import type { Transaction } from '@/types';
import type { LoadedPeriod } from './useActivityLedger';
import type { ValueNote } from './transactions.helpers';

/** One empty list for "no value updates": a new one each time was a state change, and a redraw of every day. */
const NO_NOTES: ValueNote[] = [];

/** Under the Invest chip, value updates of the holdings in view are listed beside the money moved. */
export function useValueNotes({
  wanted,
  fromDate,
  toDate,
  transactions,
  loadedPeriod,
  accountIds,
}: {
  wanted: boolean;
  /** The period asked for. */
  fromDate: string;
  toDate: string;
  /** Read again whenever the entries are. */
  transactions: Transaction[];
  /** The period on screen: only its own updates and its own failure are shown. */
  loadedPeriod: LoadedPeriod;
  /** The accounts filtered to; empty for all. */
  accountIds: string[];
}) {
  const [valueNotes, setValueNotes] = useState<{ from: string; to: string; rows: ValueNote[] } | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!wanted) {
      setValueNotes(null);
      setFailure(null);
      return;
    }
    let live = true;
    listValuationEvents(fromDate, toDate)
      .then((events) => {
        if (live) {
          setValueNotes({ from: fromDate, to: toDate, rows: events });
          setFailure(null);
        }
      })
      .catch(() => {
        if (live) {
          setValueNotes((prev) => (prev?.from === fromDate && prev.to === toDate ? prev : null));
          setFailure(`${fromDate}:${toDate}`);
        }
      });
    return () => {
      live = false;
    };
  }, [wanted, fromDate, toDate, attempt, transactions]);
  const notes = useMemo(
    () =>
      wanted && valueNotes?.from === loadedPeriod.fromDate && valueNotes.to === loadedPeriod.toDate
        ? valueNotes.rows.filter((n) => accountIds.length === 0 || accountIds.includes(n.accountId))
        : NO_NOTES,
    [wanted, valueNotes, accountIds, loadedPeriod]
  );
  return {
    notes,
    failed: wanted && failure === `${loadedPeriod.fromDate}:${loadedPeriod.toDate}`,
    retry: () => setAttempt((n) => n + 1),
  };
}
