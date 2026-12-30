import type { Account } from '@/types';
import type { Staged } from '@/types/entry';

/** An investment that money is being taken out of: what is left of it has to be said, since only its owner knows. */
export interface WithdrawalAsk {
  account: Account;
  /** Taken out in all by the entries being saved. */
  amountMinor: number;
  /** The holding's value before them, plus anything they put in. */
  valueMinor: number;
  /** The entry saved last that touches the holding; the answer is saved with it. */
  rowId: string;
}

/** What is left after a withdrawal. `units` only when the holding's units are kept. */
export interface HoldingLeft {
  valueMinor: number;
  units?: number | null;
}

/**
 * Which investments to ask about before saving `rows`. A withdrawal still to come, or dated before the holding's last
 * value (which already allows for it), needs no answer.
 */
export function withdrawalAsks(rows: Staged[], accounts: Account[], today: string): WithdrawalAsk[] {
  return accounts.flatMap((account) => {
    const inv = account.investment;
    if (!inv) return [];
    const touching = rows.flatMap((r) =>
      r.kind === 'transaction' &&
      r.type === 'transfer' &&
      r.date <= today &&
      !(inv.valuedAt && r.date < inv.valuedAt) &&
      (r.accountId === account.id || r.toAccountId === account.id)
        ? [r]
        : []
    );
    const sum = (rs: typeof touching) => rs.reduce((n, r) => n + r.amountMinor, 0);
    const out = touching.filter((r) => r.accountId === account.id);
    if (!out.length) return [];
    return [
      {
        account,
        amountMinor: sum(out),
        valueMinor: account.currentBalanceMinor + sum(touching.filter((r) => r.toAccountId === account.id)),
        rowId: touching[touching.length - 1].id,
      },
    ];
  });
}

/** What would be left if the holding is worth what Yume shows now; null when more is taken out than that. */
export function expectedLeft(ask: WithdrawalAsk): number | null {
  const left = ask.valueMinor - ask.amountMinor;
  return left >= 0 ? left : null;
}
