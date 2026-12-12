import { View, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { GLASS } from '@/components/Glass';
import { GrowFill } from '@/components/GrowFill';
import { theme } from '@/constants/theme';
import { shade } from '@/lib/color';
import { useAccent } from '@/theme/AccentContext';
import { themedStyles } from '@/theme/themedStyles';

type FeatherName = React.ComponentProps<typeof Feather>['name'];

/** A card's topic: its icon on a small frosted disc, then the name. */
export function Kicker({
  icon,
  inTile,
  children,
}: {
  icon: FeatherName | React.ReactElement;
  /** In a tile: leaves room for the ↗ in its corner. */
  inTile?: boolean;
  children: React.ReactNode;
}) {
  const { accent } = useAccent();
  return (
    <View style={[frost.kickerRow, inTile && frost.kickerInTile]}>
      {/* Tinted with the theme: a white disc on a cream card is invisible. */}
      <View style={[frost.kickerBadge, { backgroundColor: shade(accent, 88), borderWidth: 0 }]}>
        {typeof icon === 'string' ? <Feather name={icon} size={14} color={theme.colors.ink} /> : icon}
      </View>
      <Text style={frost.kicker} numberOfLines={2}>
        {children}
      </Text>
    </View>
  );
}

/**
 * A 10px frosted track filled to `pct` in `color`, with an ink tick at `marker` (where an even pace would be
 * today) when given.
 */
export function PaceBar({
  pct,
  color,
  marker,
  animKey,
  style,
  accessibilityLabel,
  height = 10,
}: {
  pct: number;
  color: string;
  marker?: number;
  animKey: string;
  /** The track's thickness; 10 by default, 8 on the flat summary cards. */
  height?: number;
  style?: StyleProp<ViewStyle>;
  /** Read out for the bar, which is otherwise decorative (the marker has no words of its own). */
  accessibilityLabel?: string;
}) {
  return (
    <View
      style={[frost.paceWrap, style]}
      accessible={accessibilityLabel != null}
      accessibilityLabel={accessibilityLabel}
    >
      <View style={[frost.paceTrack, { height, borderRadius: height / 2 }]}>
        <GrowFill
          animKey={animKey}
          pct={Math.max(0, Math.min(100, pct))}
          style={[frost.paceFill, { backgroundColor: color, borderRadius: height / 2 }]}
        />
      </View>
      {marker != null && (
        <View style={[frost.paceMarker, { left: `${Math.max(0, Math.min(100, marker))}%` }]} />
      )}
    </View>
  );
}

const frost = themedStyles(() =>
  StyleSheet.create({
    kickerRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    kickerInTile: { paddingRight: 20 },
    kickerBadge: {
      width: 28,
      height: 28,
      borderRadius: theme.radius.md,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: GLASS.fillStrong,
      borderWidth: 1,
      borderColor: GLASS.edge,
    },
    kicker: {
      flexShrink: 1,
      fontFamily: theme.font.bodyBold,
      fontSize: 13,
      color: theme.colors.textSecondary,
    },

    paceWrap: { justifyContent: 'center', marginTop: 2 },
    paceTrack: {
      height: 10,
      borderRadius: 5,
      // The heroes are solid cream cards now, so the track is the soft tray tone (a white track vanished on them).
      backgroundColor: theme.colors.trayTrack,
      overflow: 'hidden',
    },
    paceFill: { height: '100%', borderRadius: 5 },
    paceMarker: {
      position: 'absolute',
      top: -4,
      bottom: -4,
      width: 2,
      marginLeft: -1,
      borderRadius: 1,
      backgroundColor: theme.colors.action,
    },
  })
);
