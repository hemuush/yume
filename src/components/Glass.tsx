import { theme } from '@/constants/theme';
import { themedValue } from '@/theme/themedStyles';

/**
 * The fill and edge of a control that sits on the page (a round header button, a period pill, a search field): white
 * on the paper with a hairline edge, no shadow. The name is from the earlier frosted-glass look; the colours are the
 * quiet look's, and they follow the colour mode.
 */
export const GLASS = themedValue(() => ({
  fillStrong: theme.colors.surface,
  edge: theme.colors.borderSoft,
}));
