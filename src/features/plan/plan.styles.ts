import { themedValue } from '@/theme/themedStyles';
import { SCREEN } from '@/components/screenStyles';

/** A group on the Plan and Reports pages: flat on the page, on the screen gutter. */
export const planWorkspaceCard = themedValue(() => ({
  marginHorizontal: SCREEN.gutter,
}));
