/** What goes on the family sheet, and that a saved or restored choice can’t break it. */
jest.mock('@/db/currencyCache', () => ({
  ...jest.requireActual('@/db/currencyCache'),
  getCachedCurrency: () => 'INR',
}));

import {
  buildFamilyData,
  familyDetail,
  familySections,
  parseFamilySheetPrefs,
  DEFAULT_FAMILY_SHEET,
  FAMILY_NOTE_MAX,
} from './familySheet';
import type { Account, Loan } from '@/types';

const account = (patch: Partial<Account>): Account =>
  ({
    id: 'a',
    name: 'Bank one',
    type: 'bank',
    currency: 'INR',
    currentBalanceMinor: 100000,
    archived: false,
    ...patch,
  }) as Account;
const loan = (patch: Partial<Loan>): Loan =>
  ({
    id: 'l',
    counterparty: 'Home loan',
    direction: 'borrowed',
    status: 'active',
    emiAmountMinor: 2150000,
    outstandingPrincipalMinor: 184000000,
    nextDueDate: '2027-01-07',
    ...patch,
  }) as Loan;

const data = buildFamilyData({
  currency: 'INR',
  accounts: [
    account({ id: 'bank' }),
    account({ id: 'save', name: 'Rainy day', type: 'savings' }),
    account({ id: 'card', name: 'A card', type: 'credit_card', currentBalanceMinor: -834000 }),
    account({ id: 'ahead', name: 'Paid ahead', type: 'credit_card', currentBalanceMinor: 500 }),
    account({ id: 'old', name: 'Old', archived: true }),
  ],
  loans: [
    loan({ id: 'home' }),
    loan({ id: 'lent', direction: 'lent', counterparty: 'Cousin' }),
    loan({ id: 'done', status: 'closed' }),
  ],
  people: [
    { id: 'p1', name: 'Amit', balanceMinor: 500000 },
    { id: 'p2', name: 'Neha', balanceMinor: -20000 },
    { id: 'p3', name: 'Square', balanceMinor: 0 },
  ],
});

it('sorts accounts, loans and people into what is had, owed and owed to you', () => {
  expect(data.have.map((l) => l.key)).toEqual(['account:bank', 'account:save']);
  expect(data.owe.map((l) => [l.key, l.amountMinor])).toEqual([
    ['account:card', 834000],
    ['account:ahead', 0],
    ['loan:home', 184000000],
    ['person:p2', 20000],
  ]);
  expect(data.owed.map((l) => l.key)).toEqual(['loan:lent', 'person:p1']);
});

it('marks only savings and investment amounts as private', () => {
  expect(data.have.map((l) => l.isPrivate)).toEqual([false, true]);
});

it('leaves the instalment out when amounts are off', () => {
  const home = data.owe.find((l) => l.key === 'loan:home')!;
  expect(familyDetail(home, true)).toContain('EMI ₹21,500');
  expect(familyDetail(home, false)).not.toContain('₹');
  expect(familyDetail(home, false)).toContain('next 7 Jan 2027');
});

it('drops a section that is switched off or empty', () => {
  expect(familySections(data, { ...DEFAULT_FAMILY_SHEET, owe: false }).map((s) => s.key)).toEqual([
    'have',
    'owed',
  ]);
  expect(familySections({ have: [], owe: [], owed: [] }, DEFAULT_FAMILY_SHEET)).toEqual([]);
});

it('reads a saved choice, and falls back to the defaults for anything broken', () => {
  expect(parseFamilySheetPrefs(null)).toEqual(DEFAULT_FAMILY_SHEET);
  expect(parseFamilySheetPrefs('not json')).toEqual(DEFAULT_FAMILY_SHEET);
  expect(parseFamilySheetPrefs('{"owe":false,"have":"no","note":7}')).toEqual({
    ...DEFAULT_FAMILY_SHEET,
    owe: false,
  });
  const long = JSON.stringify({ note: 'x'.repeat(FAMILY_NOTE_MAX + 5) });
  expect(parseFamilySheetPrefs(long).note).toHaveLength(FAMILY_NOTE_MAX);
});

it('leaves out a loan that has not started', () => {
  const sheet = buildFamilyData(
    { currency: 'INR', accounts: [], people: [], loans: [loan({ id: 'later', startDate: '2026-11-01' })] },
    '2026-10-01'
  );
  expect(sheet.owe).toEqual([]);
});
