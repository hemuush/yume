import { Pressable, View, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { SCREEN } from '@/components/screenStyles';
import { withPressedTint } from '@/lib/pressed';
import { useAccent } from '@/theme/AccentContext';
import { themedStyles } from '@/theme/themedStyles';
import { useStacked } from '@/hooks/useStacked';

function Stat({
  value,
  label,
  icon,
  stacked,
  onPress,
}: {
  value: number;
  label: string;
  icon: React.ComponentProps<typeof Feather>['name'];
  stacked: boolean;
  onPress: () => void;
}) {
  const { accent } = useAccent();
  return (
    <Pressable
      style={withPressedTint(accent, [styles.stat, stacked && styles.statStacked])}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${value} ${label}`}
    >
      <View style={styles.disc}>
        <Feather name={icon} size={16} accessible={false} color={theme.colors.onFlat} />
      </View>
      <Text style={styles.value}>{value}</Text>
      <View style={styles.destination}>
        <Text style={styles.label}>{label}</Text>
        <Feather accessible={false} name="chevron-right" size={13} color={theme.colors.link} />
      </View>
    </Pressable>
  );
}

/** Three shortcut tiles: an icon, the count and its name, each opening its screen. */
export function LinkTiles({
  entries,
  loans,
  friends,
  onEntries,
  onLoans,
  onFriends,
}: {
  entries: number;
  loans: number;
  friends: number;
  onEntries: () => void;
  onLoans: () => void;
  onFriends: () => void;
}) {
  const stacked = useStacked();
  return (
    <View style={[styles.strip, stacked && styles.stripStacked]}>
      <Stat
        icon="list"
        value={entries}
        label={entries === 1 ? 'Entry' : 'Entries'}
        stacked={stacked}
        onPress={onEntries}
      />
      <Stat
        icon="credit-card"
        value={loans}
        label={loans === 1 ? 'Active loan' : 'Active loans'}
        stacked={stacked}
        onPress={onLoans}
      />
      <Stat
        icon="users"
        value={friends}
        label={friends === 1 ? 'Friend' : 'Friends'}
        stacked={stacked}
        onPress={onFriends}
      />
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    strip: { flexDirection: 'row', gap: 8, marginHorizontal: SCREEN.gutter },
    stripStacked: { flexDirection: 'column' },
    stat: {
      flex: 1,
      minWidth: 0,
      paddingHorizontal: 12,
      paddingVertical: 10,
      gap: 4,
      borderRadius: theme.radius.xl,
      backgroundColor: theme.colors.home.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      ...theme.shadow.card,
    },
    statStacked: { flex: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
    disc: {
      width: 32,
      height: 32,
      borderRadius: 11,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.primary,
    },
    value: {
      fontFamily: theme.font.bodyBold,
      fontSize: 20,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textPrimary,
    },
    destination: { flexDirection: 'row', alignItems: 'center', gap: 2, flexShrink: 1 },
    label: { flexShrink: 1, fontFamily: theme.font.bodyMedium, fontSize: 12, color: theme.colors.link },
  })
);
