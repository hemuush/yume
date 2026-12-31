import { View, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { SCREEN } from '@/components/screenStyles';
import { ScaleButton } from '@/components/ScaleButton';
import { themedStyles } from '@/theme/themedStyles';
import { useStacked } from '@/hooks/useStacked';

function Stat({
  value,
  label,
  icon,
  stacked,
  first,
  onPress,
}: {
  value: number;
  label: string;
  icon: React.ComponentProps<typeof Feather>['name'];
  stacked: boolean;
  first?: boolean;
  onPress: () => void;
}) {
  return (
    <ScaleButton
      style={[
        styles.stat,
        !first && (stacked ? styles.dividerAbove : styles.dividerBefore),
        stacked && styles.statStacked,
      ]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${value} ${label}`}
    >
      <View style={styles.top}>
        <View style={styles.disc}>
          <Feather name={icon} size={13} accessible={false} color={theme.colors.onFlat} />
        </View>
        <Text style={styles.value}>{value}</Text>
      </View>
      <View style={styles.destination}>
        <Text style={styles.label}>{label}</Text>
        <Feather accessible={false} name="chevron-right" size={12} color={theme.colors.link} />
      </View>
    </ScaleButton>
  );
}

/**
 * One card with three shortcuts: an icon beside the count, its name under them, each opening its screen.
 * `children` are further rows of the same card, under them.
 */
export function LinkTiles({
  entries,
  loans,
  friends,
  onEntries,
  onLoans,
  onFriends,
  children,
}: {
  entries: number;
  loans: number;
  friends: number;
  onEntries: () => void;
  onLoans: () => void;
  onFriends: () => void;
  children?: React.ReactNode;
}) {
  const stacked = useStacked();
  return (
    <View style={styles.card}>
      <View style={[styles.strip, stacked && styles.stripStacked]}>
        <Stat
          first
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
      {children}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    card: {
      overflow: 'hidden',
      marginHorizontal: SCREEN.gutter,
      borderRadius: theme.radius.xl,
      backgroundColor: theme.colors.home.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      ...theme.shadow.card,
    },
    strip: { flexDirection: 'row' },
    stripStacked: { flexDirection: 'column' },
    stat: { flex: 1, minWidth: 0, paddingHorizontal: 10, paddingVertical: 8, gap: 4 },
    dividerBefore: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: theme.colors.home.edge },
    dividerAbove: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.home.edge },
    statStacked: { flex: 0, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 },
    top: { flexDirection: 'row', alignItems: 'center', gap: 7 },
    disc: {
      width: 24,
      height: 24,
      borderRadius: 9,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.primary,
    },
    value: {
      fontFamily: theme.font.bodyBold,
      fontSize: 17,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textPrimary,
    },
    destination: { flexDirection: 'row', alignItems: 'center', gap: 2, flexShrink: 1 },
    label: { flexShrink: 1, fontFamily: theme.font.bodyMedium, fontSize: 12, color: theme.colors.link },
  })
);
