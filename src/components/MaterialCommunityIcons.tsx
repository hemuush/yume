import createIconSet from '@expo/vector-icons/createIconSet';
import glyphs from '@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/MaterialCommunityIcons.json';

/**
 * The same icons as `@expo/vector-icons/MaterialCommunityIcons`, drawn with the font the home-screen widgets already
 * put in the APK (assets/fonts, written by the react-native-android-widget plugin in app.json). The library's own
 * entry requires the .ttf, which packed a second copy of it. Import icons from here, not from the library.
 */
const MaterialCommunityIcons = createIconSet(
  glyphs,
  // The font's file name: Android looks a family up as assets/fonts/<family>.ttf.
  'MaterialCommunityIcons',
  // Never loaded: the font is already in the app, so there is no file to fetch.
  0
) as unknown as typeof import('@expo/vector-icons/MaterialCommunityIcons').default;

export default MaterialCommunityIcons;
