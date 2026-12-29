import { useCallback, useRef, useState } from 'react';
import type { Account } from '@/types';
import type { Staged } from '@/types/entry';
import { toLocalIsoDate } from '@/lib/date';
import { withdrawalAsks, type HoldingLeft, type WithdrawalAsk } from '@/lib/withdrawal';

/** `left` null saves the withdrawal alone, as Yume always did; a null answer goes back without saving. */
export type WithdrawalAnswer = { left: HoldingLeft | null } | null;

/**
 * Asks what is left of each investment that `rows` take money out of, one sheet at a time, and hands the rows back with
 * the answers on them; null if the person went back. Nothing is saved here.
 */
export function useWithdrawalAsk() {
  const [withdrawal, setWithdrawal] = useState<WithdrawalAsk | null>(null);
  const answer = useRef<((a: WithdrawalAnswer) => void) | null>(null);

  const answerWithdrawal = useCallback((a: WithdrawalAnswer) => {
    const resolve = answer.current;
    answer.current = null;
    setWithdrawal(null);
    resolve?.(a);
  }, []);

  const askWithdrawals = useCallback(
    async (rows: Staged[], accounts: Account[]): Promise<Staged[] | null> => {
      let next = rows;
      for (const ask of withdrawalAsks(rows, accounts, toLocalIsoDate(new Date()))) {
        const said = await new Promise<WithdrawalAnswer>((resolve) => {
          answer.current = resolve;
          setWithdrawal(ask);
        });
        if (!said) return null;
        const { left } = said;
        if (!left) continue;
        next = next.map((r) =>
          r.kind === 'transaction' && r.id === ask.rowId
            ? { ...r, holdingsLeft: [...(r.holdingsLeft ?? []), { accountId: ask.account.id, ...left }] }
            : r
        );
      }
      return next;
    },
    []
  );

  return { withdrawal, askWithdrawals, answerWithdrawal };
}
