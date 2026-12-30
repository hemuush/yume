import { requireOptionalNativeModule } from 'expo';

/** Fonts the widgets already put in assets/fonts (app.json), so the app must not require them a second time. */
const EMBEDDED = ['Archivo_400Regular', 'Archivo_600SemiBold', 'Fredoka_600SemiBold'];

type FontLoader = { loadAsync(family: string, uri: string): Promise<void> };

/**
 * Text already finds these by name in assets/fonts. Registering them as well keeps `fontStyle: 'italic'` slanted:
 * found by file name alone, a family with no italic file falls back to the phone's font. expo-font's own
 * `loadAsync` skips names it sees in assets, hence the native module. A failure only costs that slant.
 */
export async function registerEmbeddedFonts(): Promise<void> {
  const loader = requireOptionalNativeModule<FontLoader>('ExpoFontLoader');
  for (const family of EMBEDDED) {
    try {
      await loader?.loadAsync(family, `asset:///fonts/${family}.ttf`);
    } catch {
      // The font still draws from assets/fonts.
    }
  }
}
