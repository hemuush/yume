import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { CATEGORY_COLOR_PALETTE } from '@/constants/theme';
import { GOAL_ICON_CHOICES, goalColorAt, goalIconFor, goalLook } from './goalLook';

it('picks an icon from what the name says, and a piggy bank when it says nothing', () => {
  expect(goalIconFor('Goa trip')).toBe('palm-tree');
  expect(goalIconFor('Emergency fund')).toBe('umbrella');
  expect(goalIconFor('New laptop')).toBe('laptop');
  expect(goalIconFor('Fund')).toBe('piggy-bank');
  // A word inside another is not the word.
  expect(goalIconFor('My goals')).toBe('piggy-bank');
  expect(goalIconFor('Spring cleaning')).toBe('piggy-bank');
});

it('keeps a stored look, and replaces a missing or damaged one', () => {
  expect(goalLook({ name: 'x', icon: 'car', color: '#C9B8FF' })).toEqual({ icon: 'car', color: '#C9B8FF' });
  expect(goalLook({ name: 'New car', icon: '<not an icon>', color: 'red' })).toEqual({
    icon: 'car',
    color: CATEGORY_COLOR_PALETTE[0],
  });
});

it('offers only icons the font has, each once, and goes round the colours', () => {
  const glyphs = MaterialCommunityIcons.glyphMap as Record<string, number>;
  expect(GOAL_ICON_CHOICES.filter((name) => !(name in glyphs))).toEqual([]);
  expect(new Set(GOAL_ICON_CHOICES).size).toBe(GOAL_ICON_CHOICES.length);
  expect(goalColorAt(CATEGORY_COLOR_PALETTE.length)).toBe(goalColorAt(0));
});
