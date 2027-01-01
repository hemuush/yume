import { StyleSheet, View } from 'react-native';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';
import { HEADER } from './headerMetrics';

/** The white disc under a header's icon, a little smaller than the target a finger gets. */
export function HeaderDisc() {
  return <View style={styles.disc} pointerEvents="none" />;
}

const styles = themedStyles(() =>
  StyleSheet.create({
    disc: {
      position: 'absolute',
      width: HEADER.disc,
      height: HEADER.disc,
      borderRadius: HEADER.disc / 2,
      backgroundColor: theme.colors.surface,
    },
  })
);
