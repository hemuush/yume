/**
 * Text keeps to the type scale (constants/theme.ts), so a row name or a caption is the same size on every screen.
 * Half sizes and the sizes between two steps are what made neighbouring cards look slightly different.
 */
import fs from 'fs';
import path from 'path';

const root = path.join(__dirname, '..', '..');

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === 'widgets' ? [] : sourceFiles(p);
    return /\.tsx?$/.test(e.name) && !/\.test\./.test(e.name) ? [p] : [];
  });
}

it('writes small text only in the sizes of the scale', () => {
  const offenders = [...sourceFiles(path.join(root, 'app')), ...sourceFiles(path.join(root, 'src'))].flatMap(
    (f) =>
      [...fs.readFileSync(f, 'utf8').matchAll(/fontSize: *([0-9.]+)/g)]
        .map((m) => Number(m[1]))
        .filter((size) => size >= 11 && size <= 17 && ![11, 12, 13, 15, 17].includes(size))
        .map((size) => `${path.relative(root, f)} ${size}`)
  );
  expect(offenders).toEqual([]);
});
