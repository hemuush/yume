import { StyleSheet } from 'react-native';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';

/**
 * How a row of choices looks, whichever component draws it: the choices sit in one white pill, and a smaller pill in the
 * logo's sky glides to the chosen one.
 */
export const pickStyles = themedStyles(() =>
  StyleSheet.create({
    // Drawn over what follows it, so the soft light of a figure under it does not tint the track.
    track: { borderRadius: theme.radius.pill, backgroundColor: theme.colors.surface, zIndex: 1 },
    // On a white tile the track is the page's own colour instead.
    trackOnTile: { backgroundColor: theme.colors.background },
    // Two to a row at large text: too tall for a pill's round ends.
    trackTall: { borderRadius: theme.radius.xl },
    picked: { borderRadius: theme.radius.pill, backgroundColor: theme.colors.picked },
    // One weight either way, so choosing a word never changes its width and moves the one beside it.
    word: {
      flexShrink: 1,
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      textAlign: 'center',
      color: theme.colors.textSecondary,
    },
    wordPicked: { color: theme.colors.onPicked },
  })
);
