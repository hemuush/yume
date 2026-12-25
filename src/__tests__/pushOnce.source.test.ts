/**
 * A button that opens a page goes through `pushOnce`, so a fast double tap opens one page, not two stacked. Only a push
 * no finger makes may call `router.push` itself.
 */
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

const ROOT = join(__dirname, '..', '..');
const ALLOWED = [
  'src/lib/pushOnce.ts',
  // An old link to Scheduled that now belongs to a screen of its own.
  'src/features/recurring/RecurringScreen.tsx',
];

it('opens pages from a tap with pushOnce only', () => {
  const offenders = ['app', 'src'].flatMap((dir) =>
    (readdirSync(join(ROOT, dir), { recursive: true }) as string[])
      .map((file) => join(dir, file).split('\\').join('/'))
      .filter((file) => /\.tsx?$/.test(file) && !/\.test\.|test-support/.test(file))
      .filter((file) => /\brouter\s*\.push\(/.test(readFileSync(join(ROOT, file), 'utf8')))
  );
  expect(offenders.sort()).toEqual([...ALLOWED].sort());
});
