import { entryLabels } from './PersonHistory';
import type { PersonLedgerEntry } from '@/types';

jest.mock('react-native-reanimated', () => require('@/test-support/reanimatedMock').createReanimatedMock());

const entry = (id: string, amountMinor: number, note = '', currency = 'INR'): PersonLedgerEntry => ({
  id,
  personId: 'p',
  transactionId: null,
  amountMinor,
  date: '2026-12-01',
  note,
  createdAt: '',
  currency,
});
/** Written oldest first here, as it happened; the ledger is newest first. */
const words = (...oldestFirst: PersonLedgerEntry[]) => {
  const labels = entryLabels([...oldestFirst].reverse());
  return oldestFirst.map((e) => labels.get(e.id));
};

it('says what each entry was from where the balance stood', () => {
  expect(words(entry('a', 500), entry('b', -500), entry('c', -300), entry('d', 300))).toEqual([
    'Lent',
    'Repaid',
    'Borrowed',
    'Paid back',
  ]);
});

it('keeps a note as written, and each currency to its own balance', () => {
  expect(words(entry('a', 500), entry('b', -100, '', 'USD'), entry('c', -100, 'Movie'))).toEqual([
    'Lent',
    'Borrowed',
    'Movie',
  ]);
});
