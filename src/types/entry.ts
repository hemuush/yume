// The shapes of an entry being typed, shared by the Add screens and the saved draft.
import type { PaymentMode, TransactionType } from '@/types';

export type EntryType = TransactionType | 'friend';

export interface StagedTx {
  id: string;
  kind: 'transaction';
  type: TransactionType;
  accountId: string;
  toAccountId: string | null;
  categoryId: string | null;
  label: string;
  /** The category's parent, when it is a subcategory. */
  parentName?: string;
  categoryIcon: string;
  categoryColor: string;
  amountMinor: number;
  date: string;
  note: string;
  /** Money back for a purchase: saved as money in against its expense category. */
  isRefund?: boolean;
  paymentMode?: PaymentMode | null;
  /** The scheduled payment the person said this is, while saving; never in a draft. */
  settles?: { ruleId: string; dueDate: string };
  /** What is left of the investments this entry takes money out of, as answered while saving; never in a draft. */
  holdingsLeft?: { accountId: string; valueMinor: number; units?: number | null }[];
}
interface StagedFriend {
  id: string;
  kind: 'friend';
  personId: string;
  personName: string;
  sign: 1 | -1;
  accountId: string | null;
  accountName: string | null;
  amountMinor: number;
  date: string;
  note: string;
}
export type Staged = StagedTx | StagedFriend;

/** One part of a split's working copy. */
export interface DraftPart {
  /** Stable while the page is open, so typing in one part never jumps to another. */
  key: string;
  categoryId: string | null;
  /** What was typed on the pad ("500", "120+45"). Unused for the first part, which holds the rest. */
  amountText: string;
}
