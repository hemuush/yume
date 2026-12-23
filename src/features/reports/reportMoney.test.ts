import { tileAmount } from './reportMoney';

it('gives a figure in full where it fits, and short where it would be cut', () => {
  expect(tileAmount(4500000, 74, 15)).toBe('₹45,000');
  expect(tileAmount(134260000, 74, 15)).toBe('₹13.4L');
  expect(tileAmount(134260000, 100, 15)).toBe('₹13,42,600');
  // Larger text takes the room sooner.
  expect(tileAmount(4500000, 74, 24)).toBe('₹45k');
});
