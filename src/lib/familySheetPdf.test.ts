/** The printed sheet: nothing typed can become markup, and long lists run onto more pages. */
jest.mock('expo-print', () => ({ printToFileAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: jest.fn() }));
jest.mock('@/db/currencyCache', () => ({
  ...jest.requireActual('@/db/currencyCache'),
  getCachedCurrency: () => 'INR',
}));

import { buildFamilySheetHtml, wrapNote, FAMILY_PAGE_ROOM } from './familySheetPdf';
import type { FamilySection } from './familySheet';

const assets = { archivo: '', archivoBold: '' };
const section = (count: number, name = 'Bank'): FamilySection => ({
  key: 'have',
  title: 'What we have',
  lines: Array.from({ length: count }, (_, i) => ({
    key: `account:${i}`,
    name: `${name} ${i}`,
    detail: 'Bank',
    amountMinor: 123400,
    currency: 'INR',
    isPrivate: false,
  })),
});
const build = (sections: FamilySection[], note = '', amounts = true) =>
  buildFamilySheetHtml({ sections, note, amounts }, '2026-12-29', assets);

it('escapes names and the note', () => {
  const { html } = build([section(1, '<img src=x>')], '<script>"a" & b</script>');
  expect(html).not.toContain('<img');
  expect(html).not.toContain('<script');
  expect(html).toContain('&lt;img src=x&gt; 0');
});

it('prints amounts only while they are on', () => {
  expect(build([section(1)]).html).toContain('₹1,234');
  expect(build([section(1)], '', false).html).not.toContain('₹');
});

it('carries a long list onto more pages without losing a line', () => {
  const perPage = Math.floor(FAMILY_PAGE_ROOM / 12);
  const { html, pageCount } = build([section(perPage * 2)]);
  expect(pageCount).toBe(3);
  expect(html.match(/class="line"/g)).toHaveLength(perPage * 2);
  expect(html).toContain('What we have (continued)');
  expect(html).toContain('Page 3 of 3');
});

it('wraps the note by words, keeps its line breaks and cuts a very long word', () => {
  expect(wrapNote('one two three', 7)).toEqual(['one two', 'three']);
  expect(wrapNote('a\n\nb')).toEqual(['a', '', 'b']);
  expect(wrapNote('abcdefgh', 3)).toEqual(['abc', 'def', 'gh']);
});
