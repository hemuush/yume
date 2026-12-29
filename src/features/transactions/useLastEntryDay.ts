import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { getLastEntryDate } from '@/db/transactionQueries';
import { onTransactionsChanged } from '@/lib/dataEvents';

/** The date of the entry furthest ahead, so Activity can be stepped as far as there is something to see. */
export function useLastEntryDay(): string | null {
  const [last, setLast] = useState<string | null>(null);
  const read = useCallback(() => {
    // Without it Activity stops at today, as before.
    getLastEntryDate().then(setLast, () => {});
  }, []);
  useFocusEffect(read);
  useEffect(() => onTransactionsChanged(read), [read]);
  return last;
}
