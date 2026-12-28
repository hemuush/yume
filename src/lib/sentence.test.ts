import { asHint, asSentence } from './sentence';

it('ends a message with exactly one mark', () => {
  expect(asSentence('Loan not found')).toBe('Loan not found.');
  expect(asSentence('Loan not found.')).toBe('Loan not found.');
  expect(asSentence('Is it open?')).toBe('Is it open?');
  expect(asSentence('')).toBe('');
});

it('drops the full stop of a one-sentence hint only', () => {
  expect(asHint('Enter a valid amount.')).toBe('Enter a valid amount');
  expect(asHint('Enter a valid amount')).toBe('Enter a valid amount');
  expect(asHint('Couldn’t remove the draft. Try again.')).toBe('Couldn’t remove the draft. Try again.');
  expect(asHint('Use 0.5% or more.')).toBe('Use 0.5% or more.');
});
