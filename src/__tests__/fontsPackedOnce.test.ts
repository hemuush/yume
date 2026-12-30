/**
 * The widgets' fonts are already in the APK (app.json, react-native-android-widget `fonts`). Requiring one of them
 * from JavaScript as well packs a second copy.
 */
import * as fs from 'fs';
import * as path from 'path';

const ROOT = path.resolve(__dirname, '../..');

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) sourceFiles(full, out);
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\./.test(name)) out.push(full);
  }
  return out;
}

function widgetFonts(): string[] {
  const app = JSON.parse(fs.readFileSync(path.join(ROOT, 'app.json'), 'utf8'));
  const plugin = app.expo.plugins.find(
    (p: unknown) => Array.isArray(p) && p[0] === 'react-native-android-widget'
  );
  return plugin[1].fonts.map((font: string) => path.basename(font, '.ttf'));
}

describe('fonts packed once', () => {
  it('no source file imports a font the widgets already embed', () => {
    const fonts = widgetFonts();
    expect(fonts.length).toBeGreaterThan(0);
    const offenders: string[] = [];
    for (const file of [...sourceFiles(path.join(ROOT, 'app')), ...sourceFiles(path.join(ROOT, 'src'))]) {
      const src = fs.readFileSync(file, 'utf8');
      for (const font of fonts) {
        // `import { Archivo_400Regular } from '@expo-google-fonts/…'`, or the icon set's own entry.
        const required =
          new RegExp(`import[^;]*\\b${font}\\b[^;]*from '@expo-google-fonts/`).test(src) ||
          new RegExp(`^import (?!type)[^;]*from '@expo/vector-icons/${font}';`, 'm').test(src);
        if (required) offenders.push(`${path.relative(ROOT, file)} → ${font}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
