import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { withPressed } from '@/lib/pressed';
import { themedStyles } from '@/theme/themedStyles';

/** Under the last entry: how many the period holds, and a way to the one before, in place of blank page. */
export function ActivityListEnd({
  count,
  scope,
  current,
  onBefore,
}: {
  count: number;
  scope: 'week' | 'month';
  /** The period shown is this week or month. */
  current: boolean;
  onBefore: () => void;
}) {
  return (
    <View style={styles.end}>
      <Text style={styles.count}>
        {count} {count === 1 ? 'entry' : 'entries'} in {current ? 'this' : 'that'} {scope}
      </Text>
      <Pressable
        onPress={() => {
          haptics.tap();
          onBefore();
        }}
        style={withPressed(styles.before)}
        accessibilityRole="button"
      >
        <Text style={styles.beforeText}>See the {scope} before</Text>
      </Pressable>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    end: { alignItems: 'center', paddingTop: 16, paddingHorizontal: 16 },
    count: { fontFamily: theme.font.bodyMedium, fontSize: 12, color: theme.colors.textMuted },
    before: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
    beforeText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.link },
  })
);
