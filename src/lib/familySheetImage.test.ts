/** The family sheet pictures: phone sized, nothing lost over several of them, and hidden amounts stay hidden. */
jest.mock('@/db/currencyCache', () => ({
  ...jest.requireActual('@/db/currencyCache'),
  getCachedCurrency: () => 'INR',
}));

import type { FamilyLine, FamilySection } from './familySheet';
import { layoutFamilyPictures, wrapNote, PICTURE_MAX_HEIGHT, type Picture } from './familySheetImage';

const TODAY = '2026-12-29';

const line = (i: number, extra: Partial<FamilyLine> = {}): FamilyLine => ({
  key: `account:${i}`,
  name: `Account ${i}`,
  detail: 'Bank account',
  amountMinor: 100000,
  currency: 'INR',
  isPrivate: false,
  ...extra,
});
const have = (lines: FamilyLine[]): FamilySection => ({ key: 'have', title: 'What we have', lines });
const words = (picture: Picture) => picture.items.flatMap((i) => (i.type === 'text' ? [i.text] : []));
const layout = (
  sections: FamilySection[],
  extra: { note?: string; amounts?: boolean; hide?: boolean } = {}
) =>
  layoutFamilyPictures(
    {
      sections,
      amounts: extra.amounts ?? true,
      note: extra.note ?? '',
      hidePrivate: extra.hide ?? false,
    },
    TODAY
  );

it('puts a short sheet on one picture, with its total', () => {
  const [only, ...rest] = layout([have([line(1), line(2)])]);
  expect(rest).toHaveLength(0);
  expect(words(only)).toEqual(expect.arrayContaining(['For my family', 'Account 2', '₹2,000']));
  expect(only.height).toBeLessThanOrEqual(PICTURE_MAX_HEIGHT);
});

it('spreads a long sheet over pictures without losing or cutting a line', () => {
  const lines = Array.from({ length: 30 }, (_, i) => line(i));
  const pictures = layout([have(lines)], { note: 'Papers are in the blue file' });
  expect(pictures.length).toBeGreaterThan(1);
  for (const picture of pictures) {
    expect(picture.height).toBeLessThanOrEqual(PICTURE_MAX_HEIGHT);
    for (const item of picture.items) expect(item.y).toBeLessThan(picture.height);
  }
  const all = pictures.flatMap(words);
  for (const { name } of lines) expect(all.filter((text) => text === name)).toHaveLength(1);
  expect(all).toContain('What we have (continued)');
  expect(all).toContain('Papers are in the blue file');
  expect(words(pictures[1])).toContain(`Made on my phone. No account numbers. 2 of ${pictures.length}`);
});

it('hides savings, and the total that would give them away, while Hide amounts is on', () => {
  const all = layout([have([line(1), line(2, { isPrivate: true, amountMinor: 1580000 })])], {
    hide: true,
  }).flatMap(words);
  expect(all).toContain('₹1,000');
  expect(all).toContain('₹••••');
  expect(all.join('|')).not.toMatch(/15,800|16,800/);
});

it('shows names only with amounts off', () => {
  const all = layout([have([line(1, { emiMinor: 500000 })])], { amounts: false }).flatMap(words);
  expect(all).toContain('Account 1');
  expect(all.join('|')).not.toContain('₹');
});

it('cuts a name too long for its line', () => {
  const all = layout([have([line(1, { name: 'A very long account name '.repeat(4) })])]).flatMap(words);
  expect(all.some((text) => text.startsWith('A very long') && text.endsWith('…'))).toBe(true);
});

it('wraps a note by its own line breaks, then by words', () => {
  expect(wrapNote('one two\nthree', 5)).toEqual(['one', 'two', 'three']);
  expect(wrapNote('abcdefgh', 3)).toEqual(['abc', 'def', 'gh']);
});
