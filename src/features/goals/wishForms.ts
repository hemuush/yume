import type { Wish, WishDraft } from '@/db/wishlist';
import { toMinor } from '@/lib/money';
import type { WishData } from './wishlistData';

/** Money as typed: '' for none. */
export const priceText = (minor: number) => (minor ? String(minor / 100) : '');
/** What was typed, in minor units; NaN when it is not an amount. */
export function parsePrice(value: string): number {
  return /^\d+(\.\d{0,2})?$/.test(value.trim()) ? toMinor(Number(value)) : NaN;
}

/** The wish form's fields as typed. */
export type WishFields = Omit<WishDraft, 'price' | 'reserved'> & { price: string; reserved: string };

export function draftOf(item?: Wish, shared?: { url: string; name: string } | null): WishFields {
  return {
    name: item?.name ?? shared?.name ?? '',
    price: priceText(item?.price ?? 0),
    priority: item?.priority ?? 'normal',
    reminder: item?.reminder ?? null,
    target: item?.target ?? null,
    note: item?.note ?? '',
    url: item?.url ?? shared?.url ?? '',
    account: item?.account ?? null,
    reserved: priceText(item?.reserved ?? 0),
    category: item?.category ?? null,
  };
}

/** What the form sets aside: nothing without an account. */
export const heldOf = (draft: WishFields) =>
  draft.account && draft.reserved ? parsePrice(draft.reserved) : 0;

/** The purchase form's fields as typed. */
export interface PurchaseFields {
  actual: string;
  /** The account it was paid from; '' until one is picked. */
  payer: string;
  category: string | null;
  date: string;
  /** Also record the money leaving the savings account it was set aside in. */
  transfer: boolean;
}

/** Accounts a purchase can be paid from. */
export const payersOf = (data: WishData) => data.accounts.filter((a) => a.type !== 'savings');

export function purchaseOf(item: Wish | undefined, data: WishData, today: string): PurchaseFields {
  const payers = payersOf(data);
  return {
    actual: priceText(item?.price ?? 0),
    payer: payers.find((a) => a.id === item?.account)?.id ?? (payers.length === 1 ? payers[0].id : ''),
    category: item?.category ?? null,
    date: today,
    transfer: false,
  };
}

/** What recording this purchase would do, given what is set aside and what the other reservations need. */
export function purchasePlan(purchase: PurchaseFields, data: WishData, item?: Wish) {
  const paid = parsePrice(purchase.actual);
  const source = data.accounts.find((a) => a.id === item?.account);
  const payer = payersOf(data).find((a) => a.id === purchase.payer);
  const funds = source && data.allocations.get(source.id);
  const reserved = item?.reserved ?? 0;
  /** What can leave the savings account without using another reservation. */
  const transferable = funds ? Math.max(0, funds.balanceMinor - funds.reservedMinor + reserved) : 0;
  const eligible = reserved > 0 && source?.type === 'savings' && !!payer && payer.type !== 'credit_card';
  const canMove = eligible && paid > 0 && Math.min(reserved, paid) <= transferable;
  const moving = canMove && purchase.transfer;
  return {
    paid,
    source,
    payer,
    eligible,
    transferable,
    canMove,
    moving,
    transferred: moving ? Math.min(reserved, paid) : 0,
    ready: !!payer && paid > 0 && data.categories.some((c) => c.id === purchase.category),
  };
}
