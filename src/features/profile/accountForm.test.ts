import { readAccountForm } from './accountForm';

const form = (over: Partial<Parameters<typeof readAccountForm>[0]> = {}) => ({
  name: ' HDFC ',
  type: 'bank' as const,
  tracked: false,
  kind: null,
  openingBalanceMinor: 5000,
  creditLimitMinor: null,
  statementDay: '',
  dueDay: '',
  minDuePct: '',
  minDueFloor: '',
  rate: '',
  maturity: '',
  ...over,
});

it('trims the name and leaves out what the type has no use for', () => {
  const read = readAccountForm(
    form({ creditLimitMinor: 100, statementDay: '5', dueDay: '25', rate: '7', maturity: '2027-01-01' })
  );
  expect(read.values).toEqual({
    name: 'HDFC',
    type: 'bank',
    openingBalanceMinor: 5000,
    creditLimitMinor: null,
    statementDay: null,
    dueDay: null,
    minDueBp: null,
    minDueFloorMinor: null,
    rateBp: null,
    maturityDate: null,
    tracked: false,
    investmentKind: null,
  });
});

it('keeps a card’s days and limit', () => {
  const read = readAccountForm(
    form({ type: 'credit_card', creditLimitMinor: 10000000, statementDay: '5', dueDay: '25', minDuePct: '5' })
  );
  expect(read.values).toMatchObject({
    creditLimitMinor: 10000000,
    statementDay: 5,
    dueDay: 25,
    minDueBp: 500,
  });
});

it('keeps a deposit’s rate and maturity, and drops the maturity of any other kind', () => {
  const deposit = form({ type: 'savings', tracked: true, rate: '7.1', maturity: '2027-01-01' });
  expect(readAccountForm({ ...deposit, kind: 'fixed_deposit' }).values).toMatchObject({
    rateBp: 710,
    maturityDate: '2027-01-01',
    investmentKind: 'fixed_deposit',
  });
  expect(readAccountForm({ ...deposit, kind: 'ppf_epf' }).values).toMatchObject({
    rateBp: 710,
    maturityDate: null,
  });
});

it('marks the amount that does not read: a limit over the cap is not the opening balance’s fault', () => {
  const card = { type: 'credit_card' } as const;
  expect(readAccountForm(form({ ...card, creditLimitMinor: NaN })).field).toBe('limit');
  expect(readAccountForm(form({ ...card, openingBalanceMinor: NaN })).field).toBe('opening');
});

it('says the first thing that is wrong, naming the limit only on a card', () => {
  expect(readAccountForm(form({ name: '  ' })).error).toBe('Enter a name');
  expect(readAccountForm(form({ openingBalanceMinor: NaN })).error).toBe('Enter a valid opening balance');
  expect(readAccountForm(form({ type: 'credit_card', creditLimitMinor: NaN })).error).toBe(
    'Enter a valid opening balance and credit limit'
  );
  expect(readAccountForm(form({ type: 'credit_card', statementDay: '40', dueDay: '25' })).error).toBe(
    'Statement and due days are days of the month, from 1 to 31'
  );
});
