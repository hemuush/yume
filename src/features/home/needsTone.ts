import type Feather from '@expo/vector-icons/Feather';
import type { BadgeTone } from '@/components/IconBadge';
import type { NeedsYouTone } from './needsYou';

/** Each urgency's badge, and the icon it falls back to. */
export const NEEDS_TONE: Record<
  NeedsYouTone,
  { badge: BadgeTone; icon: React.ComponentProps<typeof Feather>['name'] }
> = {
  urgent: { badge: 'bad', icon: 'alert-circle' },
  warn: { badge: 'warn', icon: 'pie-chart' },
  info: { badge: 'plain', icon: 'folder' },
};
