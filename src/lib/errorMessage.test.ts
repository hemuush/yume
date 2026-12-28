import { errorMessage } from './errorMessage';

it('uses the message of anything that has one', () => {
  expect(errorMessage(new Error('Disk is full'))).toBe('Disk is full');
  expect(errorMessage({ message: 'No access' })).toBe('No access');
});

it('always gives some text, so a failure is never hidden', () => {
  expect(errorMessage(new Error(''))).toBe('Error');
  expect(errorMessage('plain text')).toBe('plain text');
  expect(errorMessage(undefined)).toBe('undefined');
});
