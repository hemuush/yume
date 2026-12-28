/** Opening or closing a fold ticks under the finger on every screen, not only on some. */
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

const ROOT = join(__dirname, '..', '..');
/** An `onPress` whose whole job is to flip a state, also when it is one side of a condition (`locked ? undefined : …`). */
const SILENT_FLIP = /onPress=\{[^{}]*\(\) => set\w+\(\((\w+)\) => !\1\)\s*\}/;

it('no fold flips its state from onPress without a tick', () => {
  const screens = ['app', 'src'].flatMap((dir) =>
    readdirSync(join(ROOT, dir), { recursive: true, encoding: 'utf8' })
      .filter((name) => name.endsWith('.tsx') && !name.endsWith('.test.tsx'))
      .map((name) => join(dir, name))
  );
  expect(screens.length).toBeGreaterThan(200);
  expect(screens.filter((name) => SILENT_FLIP.test(readFileSync(join(ROOT, name), 'utf8')))).toEqual([]);
});

it('the check itself recognises a silent flip', () => {
  expect(SILENT_FLIP.test('onPress={() => setOpen((v) => !v)}')).toBe(true);
  expect(SILENT_FLIP.test('onPress={locked ? undefined : () => setOpen((v) => !v)}')).toBe(true);
  expect(SILENT_FLIP.test('onPress={() => { haptics.tap(); setOpen((v) => !v); }}')).toBe(false);
});
