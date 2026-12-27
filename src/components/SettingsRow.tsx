import { View, Pressable, Animated, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { shade } from '@/lib/color';
import { useAccent } from '@/theme/AccentContext';
import { usePressScale } from '@/hooks/usePressScale';
import { screenStyles as h } from '@/components/screenStyles';
import { useSheetSurface } from './SheetSurface';
import type { McIconName } from '@/components/iconName';
import { themedStyles } from '@/theme/themedStyles';
import { useStacked } from '@/hooks/useStacked';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/**
 * One settings row: a tinted icon tile, a label with an optional line under it, then a value, a switch
 * (`right`) or a chevron. Rows sit in one card per group (`h.card`) with hairlines between them.
 */
export function SettingsRow({
  icon,
  iconBg,
  tone,
  label,
  sub,
  subColor,
  value,
  onPress,
  onPressIn: callerPressIn,
  right,
  divider,
  expanded,
  dimmed,
  round = true,
  field = false,
  compact = false,
}: {
  icon: string;
  /** Defaults to the neutral tile; only pass a colour when it says something. */
  iconBg?: string;
  /** A group's colour from the logo's palette: a pastel tile with dark ink on it. Wins over the neutral default. */
  tone?: 'sky' | 'mint' | 'lavender' | 'coral';
  label: string;
  sub?: string;
  /** Overrides the sub text colour — used for a "never backed up" nudge, otherwise left at the default muted tone. */
  subColor?: string;
  value?: string;
  onPress?: () => void;
  /** The finger is down: a row that opens in place builds its panel now. */
  onPressIn?: () => void;
  right?: React.ReactNode;
  /** A hairline above this row — every row but a group's first. */
  divider?: boolean;
  /** Set on a row that opens in place (currency, daily goal): its chevron points up or down instead of right. */
  expanded?: boolean;
  /** Greyed out while something it depends on is off. */
  dimmed?: boolean;
  /** A round icon, as in Home's rows and every sheet's rows. On unless turned off. */
  round?: boolean;
  /** Muted field label above a prominent value (sub). */
  field?: boolean;
  /** The denser row Settings uses: a 30 dp round icon, 12 dp line under the label, 48 dp tall. */
  compact?: boolean;
}) {
  const inSheet = useSheetSurface();
  const placeValueBelow = useStacked();
  const { accent } = useAccent();
  const toneBg =
    tone &&
    {
      sky: theme.colors.primary,
      mint: theme.colors.secondary,
      lavender: theme.colors.accent,
      coral: theme.colors.coral,
    }[tone];
  const compactTint =
    compact && tone && !iconBg
      ? {
          sky: [theme.colors.primaryTint, theme.colors.link],
          mint: [theme.colors.secondaryTint, theme.colors.incomeText],
          lavender: [theme.colors.accentTint, theme.colors.accentInk],
          coral: [theme.colors.expenseTint, theme.colors.expenseText],
        }[tone]
      : undefined;
  const tileBg =
    compactTint?.[0] ?? iconBg ?? toneBg ?? (inSheet ? theme.colors.surfaceAlt : shade(accent, 92));
  const { animatedStyle, onPressIn, onPressOut } = usePressScale(0.99);
  const chevron = expanded === undefined ? 'chevron-right' : expanded ? 'chevron-up' : 'chevron-down';
  const content = (
    <>
      <View
        style={[
          h.iconTile,
          round && styles.round,
          compact && styles.compactIcon,
          inSheet && styles.sheetIcon,
          { backgroundColor: tileBg },
        ]}
      >
        <MaterialCommunityIcons
          name={icon as McIconName}
          size={17}
          color={compactTint?.[1] ?? (toneBg ? theme.colors.onFlat : theme.colors.ink)}
        />
      </View>
      <View style={h.mid}>
        <Text
          style={[
            h.title,
            field && { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textSecondary },
          ]}
        >
          {label}
        </Text>
        {value && placeValueBelow ? <Text style={styles.valueBelow}>{value}</Text> : null}
        {sub ? (
          <Text
            style={[
              h.sub,
              compact && styles.compactSub,
              field && { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.textPrimary },
              subColor && { color: subColor },
            ]}
          >
            {sub}
          </Text>
        ) : null}
      </View>
      {value && !placeValueBelow ? (
        <Text style={[styles.value, compact && styles.compactValue]}>{value}</Text>
      ) : null}
      {right ?? (onPress ? <Feather name={chevron} size={18} color={theme.colors.textMuted} /> : null)}
    </>
  );

  if (!onPress) {
    return (
      <View style={[h.row, compact && styles.compactRow, divider && h.divider, dimmed && styles.dimmed]}>
        {content}
      </View>
    );
  }
  return (
    <AnimatedPressable
      style={[
        h.row,
        compact && styles.compactRow,
        divider && h.divider,
        animatedStyle,
        dimmed && styles.dimmed,
      ]}
      onPress={onPress}
      onPressIn={() => {
        onPressIn();
        callerPressIn?.();
      }}
      onPressOut={onPressOut}
      accessibilityRole="button"
      accessibilityState={expanded === undefined ? undefined : { expanded }}
    >
      {content}
    </AnimatedPressable>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    valueBelow: {
      fontFamily: theme.font.bodyBold,
      fontSize: 13,
      color: theme.colors.textPrimary,
      marginTop: 6,
    },
    value: {
      fontFamily: theme.font.bodyBold,
      fontSize: 13,
      color: theme.colors.textSecondary,
      flexShrink: 1,
      maxWidth: '40%',
      textAlign: 'right',
    },
    dimmed: { opacity: theme.opacity.disabled },
    compactRow: { minHeight: 48, paddingVertical: 6 },
    compactIcon: { width: 30, height: 30 },
    compactSub: { fontFamily: theme.font.body, fontSize: 12, lineHeight: 17, marginTop: 0 },
    compactValue: { fontFamily: theme.font.bodyBold, fontSize: 12 },
    round: { borderRadius: 19 },
    sheetIcon: { width: 40, height: 40, borderRadius: 20 },
  })
);
