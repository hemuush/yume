/** Opening or closing a fold ticks under the finger on every screen, not only on some. */
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

const SRC = join(__dirname, '..');

it('no fold flips its state from onPress without a tick', () => {
  const silent = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
    .filter((name) => name.endsWith('.tsx') && !name.endsWith('.test.tsx'))
    .filter((name) =>
      /onPress=\{\(\) => set\w+\(\((\w+)\) => !\1\)\}/.test(readFileSync(join(SRC, name), 'utf8'))
    );
  expect(silent).toEqual([]);
});
