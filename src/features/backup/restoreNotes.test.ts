import { skippedNote } from './restoreNotes';

it('names what a restore skipped, one or many, and says nothing when all of it came', () => {
  expect(skippedNote([])).toBe('');
  expect(skippedNote(['a.x'])).toBe(
    '1 field in this backup isn’t part of this version of Yume and was skipped (a.x). Everything else was restored.'
  );
  expect(skippedNote(['a.x', 'b.y'])).toMatch(
    /^2 fields in this backup aren’t part .* were skipped \(a\.x, b\.y\)/
  );
});
