import { useCallback } from 'react';
import { router, useFocusEffect } from 'expo-router';

/**
 * A yume:// link to a screen that does not exist (an old shortcut, a mistyped link) opens Home, in place of Expo
 * Router's own "Unmatched Route" page. dismissTo, not Redirect: it goes back to the tabs already underneath
 * rather than putting a second copy of them on top.
 */
export default function NotFound() {
  useFocusEffect(useCallback(() => router.dismissTo('/'), []));
  return null;
}
