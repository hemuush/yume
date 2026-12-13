// Expo Sharing delivers text to its native module. Keep the URL itself out of route params.
export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  return /^yume:\/\/expo-sharing\/?$/i.test(path) ? '/savings-goals?view=share' : path;
}
