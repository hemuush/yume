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
import { badgeInk, IconBadge } from './IconBadge';
import { ROW_GLYPH } from './rowMetrics';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/**
 * One settings row: an icon on its badge, a label with an optional line under it, then a value, a switch (`right`) or a
 * chevron. A fine rule between rows starts where the labels do.
 */
export function SettingsRow({
  icon,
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
  roomy = false,
}: {
  icon: string;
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
  /** With `compact`, Profile's Settings rows: 58 dp tall, a 12 pt second line and the value in the ink. */
  roomy?: boolean;
}) {
  const placeValueBelow = useStacked();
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
      <IconBadge>
        <MaterialCommunityIcons name={icon as McIconName} size={ROW_GLYPH} color={badgeInk()} />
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
              roomy && styles.roomySub,
              field && { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.textPrimary },
              subColor && { color: subColor },
            ]}
          >
            {sub}
          </Text>
        ) : null}
      </View>
      {value && !placeValueBelow ? (
        <Text style={[styles.value, compact && styles.compactValue, roomy && styles.roomyValue]}>
          {value}
        </Text>
      ) : null}
      {right ?? (onPress ? chevron : null)}
    </>
  );

  if (!onPress) {
    return (
      <View style={[h.row, compact && styles.compactRow, roomy && styles.roomyRow, dimmed && styles.dimmed]}>
        {content}
      </View>
    );
  }
  return (
    <AnimatedPressable
      style={[
        h.row,
        compact && styles.compactRow,
        roomy && styles.roomyRow,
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
    roomyRow: { paddingVertical: 9, minHeight: 58 },
    roomySub: { fontFamily: theme.font.body, fontSize: 12, lineHeight: 17 },
    roomyValue: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.textPrimary },
  })
);
