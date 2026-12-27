import ReanimatedAnimated from 'react-native-reanimated';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { CONTENT_ENTER, ROW_EXIT } from '@/lib/animation';
import { useAccent } from '@/theme/AccentContext';
import { themeInk } from '@/theme/interactionColors';
import { styles } from './transactions.styles';

/** While a line is lifted: how to move it. The arrows stay available to screen readers as actions. */
export function ActivityDragHint({ bottom }: { bottom: number }) {
  const { accent } = useAccent();
  return (
    <ReanimatedAnimated.View
      entering={CONTENT_ENTER}
      exiting={ROW_EXIT}
      pointerEvents="none"
      style={[styles.dragHint, { bottom, backgroundColor: themeInk(accent) }]}
    >
      <Feather name="move" size={16} color={theme.colors.onInk} />
      <Text style={styles.dragHintText}>Drag up or down, let go to drop it</Text>
    </ReanimatedAnimated.View>
  );
}
