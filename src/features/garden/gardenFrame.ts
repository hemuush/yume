import { StyleSheet, useWindowDimensions } from 'react-native';
import { SCREEN } from '@/components/screenStyles';
import { MAX_FONT_SCALE } from '@/components/Text';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';

/** The garden's height at normal text size. */
const SCENE_HEIGHT = 276;
/** How much taller the card gets at double text size, so Suu's note never meets the plants. */
const LARGE_TEXT_ROOM = 160;

/** The card's two faces and its placeholder share one height, which follows the phone's text size. */
export function useSceneHeight(): number {
  const { fontScale } = useWindowDimensions();
  const extra = Math.min(MAX_FONT_SCALE, Math.max(1, fontScale)) - 1;
  return Math.round(SCENE_HEIGHT + LARGE_TEXT_ROOM * extra);
}

/** The frame those three share, so turning the card or finishing loading moves nothing. */
export const gardenFrame = themedStyles(() =>
  StyleSheet.create({
    card: {
      marginHorizontal: SCREEN.gutter,
      marginTop: theme.layout.screenTopGap,
    },
  })
);
