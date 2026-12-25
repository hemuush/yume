import { View, StyleSheet } from 'react-native';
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
  children,
}: {
  icon: FeatherName | React.ReactElement;
  children: React.ReactNode;
}) {
  const { accent } = useAccent();
  return (
    <View style={frost.kickerRow}>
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

/** A 10px track filled to `pct` in `color`. */
export function PaceBar({
  pct,
  color,
  animKey,
  accessibilityLabel,
}: {
  pct: number;
  color: string;
  animKey: string;
  /** Read out for the bar, which is otherwise decorative. */
  accessibilityLabel?: string;
}) {
  return (
    <View
      style={frost.paceWrap}
      accessible={accessibilityLabel != null}
      accessibilityLabel={accessibilityLabel}
    >
      <View style={frost.paceTrack}>
        <GrowFill
          animKey={animKey}
          pct={Math.max(0, Math.min(100, pct))}
          style={[frost.paceFill, { backgroundColor: color }]}
        />
      </View>
    </View>
  );
}

const frost = themedStyles(() =>
  StyleSheet.create({
    kickerRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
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
  })
);
