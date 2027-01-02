import { StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { ScaleButton } from '@/components/ScaleButton';
import { SCREEN } from '@/components/screenStyles';
import { theme } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { openAddOfType } from '@/lib/openAdd';
import { themedStyles } from '@/theme/themedStyles';

const SIZE = 56;
/** What the list and the Undo toast leave free under them, so neither lands on the button. */
export const ACTIVITY_ADD_SPACE = SIZE + 12;

/** Activity's round Add button, in the bottom corner: Add with an expense picked, as on Home. */
export function ActivityAddButton({ bottom }: { bottom: number }) {
  return (
    <View style={[styles.wrap, { bottom }]} pointerEvents="box-none">
      <ScaleButton
        onPress={() => {
          haptics.tap();
          void openAddOfType('expense');
        }}
        style={styles.button}
        accessibilityRole="button"
        accessibilityLabel="Add expense"
      >
        <Feather name="plus" size={24} color={theme.colors.onCoral} />
      </ScaleButton>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    wrap: { position: 'absolute', right: SCREEN.gutter },
    button: {
      width: SIZE,
      height: SIZE,
      borderRadius: SIZE / 2,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.coral,
      boxShadow: theme.colors.floatShade,
    },
  })
);
