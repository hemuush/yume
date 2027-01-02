import { memo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Collapsible } from '@/components/Collapsible';
import { FoldChevron } from '@/components/FoldChevron';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { withPressedTint } from '@/lib/pressed';
import { styles } from './goals.styles';

/**
 * Archived goals, folded under their heading at the foot of the list, as closed loans and archived accounts are. Whether
 * they show is its own state, so opening it redraws only this.
 */
export const ArchivedGoals = memo(function ArchivedGoals({
  count,
  children,
}: {
  count: number;
  /** The goals' rows, built only once the fold is opened. */
  children: () => React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [warm, setWarm] = useState(false);
  if (count === 0) return null;
  return (
    <View style={styles.archived}>
      <Pressable
        onPressIn={() => setWarm(true)}
        onPress={() => {
          haptics.tap();
          setOpen((v) => !v);
        }}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`Archived goals, ${count}. ${open ? 'Hide' : 'Show'}`}
        style={withPressedTint(theme.colors.link, styles.archivedHeader)}
      >
        <Text style={styles.archivedTitle}>Archived · {count}</Text>
        <FoldChevron open={open} size={18} color={theme.colors.textMuted} />
      </Pressable>
      <Collapsible open={open} warm={warm} estimate={count * 68}>
        {() => <View>{children()}</View>}
      </Collapsible>
    </View>
  );
});
