import type { Wish } from '@/db/wishlist';
import { draftOf, heldOf, parsePrice, purchaseOf, purchasePlan } from './wishForms';
import type { WishData } from './wishlistData';

const data = {
  accounts: [
    { id: 'pot', type: 'savings' },
    { id: 'bank', type: 'bank' },
    { id: 'card', type: 'credit_card' },
  ],
  allocations: new Map([['pot', { balanceMinor: 100000, reservedMinor: 90000 }]]),
  categories: [{ id: 'home' }],
} as unknown as WishData;
const wish = { id: 'w', price: 60000, reserved: 50000, account: 'pot', category: 'home' } as Wish;
const today = '2026-10-09';
const purchase = { ...purchaseOf(wish, data, today), payer: 'bank' };

it('reads an amount as typed, and nothing else', () => {
  expect(parsePrice('600.5')).toBe(60050);
  expect(parsePrice('')).toBeNaN();
  expect(parsePrice('1.234')).toBeNaN();
});

it('sets nothing aside without an account', () => {
  const draft = draftOf(wish);
  expect(heldOf(draft)).toBe(50000);
  expect(heldOf({ ...draft, account: null })).toBe(0);
});

it('leaves the paying account to be picked when there are several and the money sits in savings', () => {
  expect(purchaseOf(wish, data, today)).toMatchObject({ payer: '', category: 'home', date: today });
  expect(purchasePlan(purchaseOf(wish, data, today), data, wish).ready).toBe(false);
  expect(purchasePlan(purchase, data, wish).ready).toBe(true);
});

it('moves the set-aside money only when asked to, and never to pay a card', () => {
  expect(purchasePlan(purchase, data, wish)).toMatchObject({ canMove: true, moving: false, transferred: 0 });
  expect(purchasePlan({ ...purchase, transfer: true }, data, wish)).toMatchObject({
    moving: true,
    transferred: 50000,
  });
  expect(purchasePlan({ ...purchase, payer: 'card', transfer: true }, data, wish)).toMatchObject({
    eligible: false,
    moving: false,
  });
});

it('offers no transfer that would use another reservation', () => {
  const short = {
    ...data,
    allocations: new Map([['pot', { balanceMinor: 60000, reservedMinor: 90000 }]]),
  } as unknown as WishData;
  expect(purchasePlan({ ...purchase, transfer: true }, short, wish)).toMatchObject({
    transferable: 20000,
    canMove: false,
    transferred: 0,
  });
});
