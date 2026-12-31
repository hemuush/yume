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
        {stacked && <Feather name={icon} size={16} accessible={false} color={theme.colors.textSecondary} />}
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
 * Three shortcuts side by side with a fine rule between: the count, its name under it, each opening its screen.
 * `children` are further rows under them.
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
    card: { marginHorizontal: SCREEN.gutter },
    strip: { flexDirection: 'row', paddingBottom: 12 },
    stripStacked: { flexDirection: 'column', paddingBottom: 0 },
    stat: { flex: 1, minWidth: 0, minHeight: 56, alignItems: 'center', justifyContent: 'center', gap: 2 },
    dividerBefore: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: theme.colors.borderSoft },
    dividerAbove: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.borderSoft },
    statStacked: { flex: 0, minHeight: 48, flexDirection: 'row', justifyContent: 'flex-start', gap: 10 },
    top: { flexDirection: 'row', alignItems: 'center', gap: 7 },
    value: {
      fontFamily: theme.font.body,
      fontSize: 22,
      lineHeight: 28,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textPrimary,
    },
    destination: { flexDirection: 'row', alignItems: 'center', gap: 2, flexShrink: 1 },
    label: { flexShrink: 1, fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.link },
  })
);
