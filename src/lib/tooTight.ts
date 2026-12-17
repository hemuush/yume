import { theme } from '@/constants/theme';

const LETTER_W = 6.8; // Approximate width in dp at 13 dp body text.

// Before layout, reserve a screen gutter and sheet padding. Once measured,
// subtract the track's own padding and the gaps between its tabs.
export function tooTight(
  options: { label: string }[],
  width: number,
  fontScale: number,
  available = width - 48,
  labelPadding = 6
): boolean {
  if (options.length < 3) return false;
  const longest = Math.max(...options.flatMap((o) => o.label.split(' ').map((word) => word.length)));
  const scale = Math.min(theme.accessibility.maxFontScale, Math.max(1, fontScale));
  return longest * LETTER_W * scale + labelPadding > available / options.length;
}
