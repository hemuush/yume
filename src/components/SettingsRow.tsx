import { View, Pressable, Animated, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { FoldChevron } from '@/components/FoldChevron';
import MaterialCommunityIcons from './MaterialCommunityIcons';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { usePressScale } from '@/hooks/usePressScale';
import { screenStyles as h } from '@/components/screenStyles';
import type { McIconName } from '@/components/iconName';
import { themedStyles } from '@/theme/themedStyles';
import { useStacked } from '@/hooks/useStacked';
import { badgeInk, IconBadge, type BadgeTone } from './IconBadge';
import { ROW_GLYPH } from './rowMetrics';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

const TONES: Record<'sky' | 'mint' | 'lavender' | 'coral', BadgeTone> = {
  sky: 'plain',
  mint: 'good',
  lavender: 'lavender',
  coral: 'bad',
};

/**
 * One settings row: an icon on its badge, a label with an optional line under it, then a value, a switch (`right`) or a
 * chevron. A fine rule between rows starts where the labels do.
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
  field = false,
  compact = false,
}: {
  icon: string;
  /** Set where the row says something to notice: its badge is amber. */
  iconBg?: string;
  /** A group's colour: the badge and its icon are drawn in it. `iconBg` wins over it. */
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
  /** Muted field label above a prominent value (sub). */
  field?: boolean;
  /** The denser row Settings uses, with a smaller value. */
  compact?: boolean;
}) {
  const placeValueBelow = useStacked();
  const badge: BadgeTone = iconBg ? 'warn' : tone ? TONES[tone] : 'plain';
  const { animatedStyle, onPressIn, onPressOut } = usePressScale(0.99);
  const chevron =
    expanded === undefined ? (
      <Feather name="chevron-right" size={16} color={theme.colors.textMuted} />
    ) : (
      <FoldChevron open={expanded} size={16} color={theme.colors.textMuted} />
    );
  const content = (
    <>
      {divider && <View style={h.rowRule} />}
      <IconBadge tone={badge}>
        <MaterialCommunityIcons name={icon as McIconName} size={ROW_GLYPH} color={badgeInk(badge)} />
      </IconBadge>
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
      {right ?? (onPress ? chevron : null)}
    </>
  );

  if (!onPress) {
    return <View style={[h.row, compact && styles.compactRow, dimmed && styles.dimmed]}>{content}</View>;
  }
  return (
    <AnimatedPressable
      style={[h.row, compact && styles.compactRow, animatedStyle, dimmed && styles.dimmed]}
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
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      color: theme.colors.textSecondary,
      flexShrink: 1,
      maxWidth: '40%',
      textAlign: 'right',
    },
    dimmed: { opacity: theme.opacity.disabled },
    compactRow: { paddingVertical: 8 },
    compactValue: { fontFamily: theme.font.bodyMedium, fontSize: 12 },
  })
);
