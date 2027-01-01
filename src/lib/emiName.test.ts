import { emiName } from './emiName';

it('names a loan’s payment after the loan, without saying EMI twice', () => {
  expect(emiName('Car loan')).toBe('Car loan EMI');
  expect(emiName('Laptop EMI')).toBe('Laptop EMI');
  expect(emiName(' phone emi ')).toBe('phone emi');
  // "EMI" inside another word, or not at the end, is part of the loan's own name.
  expect(emiName('Remi')).toBe('Remi EMI');
  expect(emiName('EMI card')).toBe('EMI card EMI');
});
