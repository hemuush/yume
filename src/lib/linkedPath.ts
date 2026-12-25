/** Expo Sharing delivers text to its native module. Keep the URL itself out of route params. */
export function redirectShare(path: string): string {
  return /^yume:\/\/expo-sharing\/?$/i.test(path) ? '/savings-goals?view=share' : path;
}

/** The screen a `yume://` link (widget, shortcut, share) asks for, or null if it is not one. */
export function linkedPath(url: string): string | null {
  const shared = redirectShare(url);
  if (shared !== url) return shared;
  const match = /^yume:\/\/\/?(.+)$/i.exec(url);
  return match ? `/${match[1]}` : null;
}
