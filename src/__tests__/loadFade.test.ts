/**
 * A screen that shows placeholders while it loads must fade its content in when the data arrives (LoadFade, a
 * SolidFade around it, or `entering={CONTENT_ENTER}`), instead of cutting from grey bars to cards. Garden is left out:
 * its own decorative flow has its own timings (docs/reports/CALM_MOTION_2026_11_11.md).
 */
import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

const ROOT = join(__dirname, '..', '..');
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    return /\.tsx$/.test(name) && !/\.test\./.test(name) ? [path] : [];
  });

/** Every screen: the route files, and the screens that live with their features. */
const allScreens = [
  ...files(join(ROOT, 'app')),
  ...files(join(ROOT, 'src', 'features')).filter((f) => /Screen\.tsx$/.test(f)),
];

const EXEMPT = ['GardenScreen.tsx'];
const screens = allScreens.filter(
  (f) =>
    /Skeleton/.test(readFileSync(f, 'utf8')) && !EXEMPT.some((name) => f.endsWith(name)) && !/_layout/.test(f)
);

it('looks at the screens that show placeholders', () => {
  expect(screens.length).toBeGreaterThan(12);
});

it.each(screens.map((f) => [f.slice(ROOT.length + 1), f]))(
  '%s fades its content in after loading',
  (_name, file) => {
    expect(readFileSync(file, 'utf8')).toMatch(/LoadFade|SolidFade|CONTENT_ENTER/);
  }
);
