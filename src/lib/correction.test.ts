/** How a corrected balance is explained beside it. */
import { correctionText } from './correction';
import type { Account } from '@/types';

const account = (over: Partial<Account>) => ({ type: 'bank', currency: 'INR', ...over }) as Account;

it.each([
  [{}, undefined],
  [{ correctedMinor: -24_700 }, 'Corrected by −₹247'],
  [{ correctedMinor: 24_750 }, 'Corrected by +₹247.50'],
  [{ type: 'credit_card' as const, correctedMinor: -100 }, 'Corrected: ₹1 more owed'],
  [{ type: 'credit_card' as const, correctedMinor: 100 }, 'Corrected: ₹1 less owed'],
  // An investment's figure is its last value update, not what its entries add up to.
  [{ correctedMinor: 100, investment: {} as Account['investment'] }, undefined],
])('%j reads %s', (over, text) => expect(correctionText(account(over))).toBe(text));

it('gives away neither the amount nor its direction while amounts are hidden', () => {
  expect(correctionText(account({ correctedMinor: -24_700 }), true)).toBe('Corrected by ₹••••');
});
