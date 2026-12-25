import type Feather from '@expo/vector-icons/Feather';
import { theme } from '@/constants/theme';
import type { NeedsYouTone } from './needsYou';

import { themedValue } from '@/theme/themedStyles';
/** Each urgency's colour (the row's rail and icon) and its fallback icon. Also the bell hero's chips. */
export const NEEDS_TONE = themedValue<
  Record<NeedsYouTone, { color: string; icon: React.ComponentProps<typeof Feather>['name'] }>
>(() => ({
  urgent: { color: theme.colors.expense, icon: 'alert-circle' },
  warn: { color: theme.colors.warnInk, icon: 'pie-chart' },
  info: { color: theme.colors.link, icon: 'folder' },
}));
