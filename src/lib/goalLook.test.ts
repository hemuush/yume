import { CATEGORY_COLOR_PALETTE } from '@/constants/theme';
import { goalColorAt, goalIconFor, goalLook } from './goalLook';

it('picks an icon from what the name says, and a piggy bank when it says nothing', () => {
  expect(goalIconFor('Goa trip')).toBe('palm-tree');
  expect(goalIconFor('Emergency fund')).toBe('umbrella');
  expect(goalIconFor('New laptop')).toBe('laptop');
  expect(goalIconFor('Fund')).toBe('piggy-bank');
  // A word inside another is not the word.
  expect(goalIconFor('My goals')).toBe('piggy-bank');
  expect(goalIconFor('Spring cleaning')).toBe('piggy-bank');
  expect(goalIconFor('Coffee machine')).toBe('piggy-bank');
  expect(goalIconFor('School fees')).toBe('school');
  expect(goalIconFor('New mobile')).toBe('cellphone');
});

it('keeps a stored look, and replaces a missing or damaged one', () => {
  expect(goalLook({ name: 'x', icon: 'car', color: '#C9B8FF' })).toEqual({ icon: 'car', color: '#C9B8FF' });
  expect(goalLook({ name: 'New car', icon: '<not an icon>', color: 'red' })).toEqual({
    icon: 'car',
    color: CATEGORY_COLOR_PALETTE[0],
  });
});

it('goes round the colours', () => {
  expect(goalColorAt(CATEGORY_COLOR_PALETTE.length)).toBe(goalColorAt(0));
});
