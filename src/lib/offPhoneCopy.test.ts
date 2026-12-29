import { hasRecentOffPhoneCopy } from './offPhoneCopy';

const now = new Date('2026-12-29T10:00:00Z');

it.each([
  ['none', null, false],
  ['one from today', '2026-12-29T09:00:00Z', true],
  ['one 30 days old', '2026-11-29T10:00:00Z', true],
  ['one a little older', '2026-11-29T09:59:00Z', false],
  ['one a few hours ahead, after a time zone change', '2026-12-29T15:30:00Z', true],
  ['one made with the clock far ahead', '2027-12-29T10:00:00Z', false],
  ['an unreadable date', 'soon', false],
])('a copy elsewhere counts as recent: %s', (_name, at, recent) => {
  expect(hasRecentOffPhoneCopy(at, now)).toBe(recent);
});
