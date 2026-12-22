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
  first,
  icon,
  stacked,
  onPress,
}: {
  value: number;
  label: string;
  first?: boolean;
  icon: React.ComponentProps<typeof Feather>['name'];
  stacked: boolean;
  onPress: () => void;
}) {
  const { accent } = useAccent();
  return (
    <Pressable
      style={withPressedTint(accent, [
        styles.stat,
        stacked && styles.statStacked,
        !first && (stacked ? styles.dividerTop : styles.dividerLeft),
      ])}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${value} ${label}`}
    >
      <View style={styles.count}>
        <Feather name={icon} size={15} accessible={false} color={theme.colors.link} />
        <Text style={styles.value}>{value}</Text>
      </View>
      <View style={styles.destination}>
        <Text style={styles.label}>{label}</Text>
        <Feather accessible={false} name="chevron-right" size={13} color={theme.colors.link} />
      </View>
    </Pressable>
  );
}

/** Three shortcuts in one strip: the count over its name, each cell opening its screen. */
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
        first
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
    strip: {
      flexDirection: 'row',
      marginHorizontal: SCREEN.gutter,
      borderRadius: theme.radius.xl,
      backgroundColor: theme.colors.home.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      overflow: 'hidden',
      ...theme.shadow.card,
    },
    stripStacked: { flexDirection: 'column' },
    stat: {
      flex: 1,
      minWidth: 0,
      minHeight: 54,
      paddingHorizontal: 6,
      paddingVertical: 6,
      alignItems: 'center',
      justifyContent: 'center',
    },
    statStacked: { flex: 0, flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 14 },
    dividerLeft: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: theme.colors.divider },
    dividerTop: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.divider },
    count: { flexDirection: 'row', gap: 6, alignItems: 'center', maxWidth: '100%' },
    value: {
      flexShrink: 1,
      fontFamily: theme.font.bodyBold,
      fontSize: 18,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textPrimary,
    },
    destination: { flexDirection: 'row', alignItems: 'center', gap: 2, flexShrink: 1 },
    label: { flexShrink: 1, fontFamily: theme.font.bodyMedium, fontSize: 12, color: theme.colors.link },
  })
);
