import { sharedProduct, validProductUrl } from './productLink';
import { redirectSystemPath } from '../../app/+native-intent';
it('reads a shop share locally and leaves normal routes alone', () => {
  expect(sharedProduct('Running shoes - https://shop.example.com/item?size=7')).toEqual({
    name: 'Running shoes',
    url: 'https://shop.example.com/item?size=7',
  });
  expect(sharedProduct('https://store.example/p')).toEqual({ name: '', url: 'https://store.example/p' });
  expect(redirectSystemPath({ path: 'yume://expo-sharing', initial: true })).toBe(
    '/savings-goals?view=share'
  );
  expect(redirectSystemPath({ path: 'yume://add-transaction', initial: false })).toBe(
    'yume://add-transaction'
  );
});
it.each([
  'http://shop.example',
  'file:///tmp/a',
  'https://user:pass@shop.example',
  'javascript:alert(1)',
  'https://',
  'https://example.org/' + 'a'.repeat(2050),
])('rejects unsafe or oversized input', (value) => {
  expect(validProductUrl(value)).toBe(false);
  expect(sharedProduct(value)).toBeNull();
});
