/**
 * Every error banner is the shared `ErrorBanner` (or `ScreenLoadError` with `embedded`), so it looks the same, fades
 * in and out instead of popping, keeps its Retry and is read aloud. A screen with an `errorBanner` style of its own
 * would drift from that.
 */
import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

const ROOT = join(__dirname, '..', '..');
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory())
      return /__tests__|test-support|node_modules/.test(path) ? [] : files(path);
    return /\.tsx?$/.test(name) && !/\.test\./.test(name) ? [path] : [];
  });
const sources = [...files(join(ROOT, 'app')), ...files(join(ROOT, 'src'))];
const naming = (pattern: RegExp) =>
  sources.filter((f) => pattern.test(readFileSync(f, 'utf8'))).map((f) => f.slice(ROOT.length + 1));

it('has no screen drawing an error banner of its own', () => {
  expect(naming(/\berrorBanner\b/)).toEqual([]);
});

it('uses the shared banner across the screens', () => {
  expect(naming(/<ErrorBanner\b|\bembedded\b/).length).toBeGreaterThan(15);
});
