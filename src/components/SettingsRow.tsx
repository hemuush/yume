import { View, Pressable, Animated, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import MaterialCommunityIcons from './MaterialCommunityIcons';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { usePressScale } from '@/hooks/usePressScale';
import { screenStyles as h } from '@/components/screenStyles';
import type { McIconName } from '@/components/iconName';
import { themedStyles } from '@/theme/themedStyles';
import { useStacked } from '@/hooks/useStacked';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** The icon slot and the gap after it: labels start 36 in, as in every list of the app. */
const ICON = 20;
const GAP = 16;

/**
 * One settings row: a thin line icon on the gutter, a label with an optional line under it, then a value, a switch
 * (`right`) or a chevron. A fine rule between rows starts where the labels do.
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
  /** Set where the row says something to notice: its icon is drawn in amber. */
  iconBg?: string;
  /** A group's colour: the icon's line is drawn in it. `iconBg` wins over it. */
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
  /** From the icon-disc look; draws nothing now. Kept while its callers pass it. */
  round?: boolean;
  /** Muted field label above a prominent value (sub). */
  field?: boolean;
  /** The denser row Settings uses: a 12 line under the label, 48 dp tall. */
  compact?: boolean;
}) {
  const placeValueBelow = useStacked();
  const tint = iconBg
    ? theme.colors.warnInk
    : tone
      ? {
          sky: theme.colors.link,
          mint: theme.colors.incomeText,
          lavender: theme.colors.accentInk,
          coral: theme.colors.expenseText,
        }[tone]
      : theme.colors.textPrimary;
  const { animatedStyle, onPressIn, onPressOut } = usePressScale(0.99);
  const chevron = expanded === undefined ? 'chevron-right' : expanded ? 'chevron-up' : 'chevron-down';
  const content = (
    <>
      {divider && <View style={styles.rule} />}
      <View style={styles.icon}>
        <MaterialCommunityIcons name={icon as McIconName} size={ICON} color={tint} />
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
      {right ?? (onPress ? <Feather name={chevron} size={16} color={theme.colors.textMuted} /> : null)}
    </>
  );

  if (!onPress) {
    return (
      <View style={[h.row, styles.row, compact && styles.compactRow, dimmed && styles.dimmed]}>
        {content}
      </View>
    );
  }
  return (
    <AnimatedPressable
      style={[h.row, styles.row, compact && styles.compactRow, animatedStyle, dimmed && styles.dimmed]}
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
    row: { columnGap: GAP },
    icon: { width: ICON, alignItems: 'center' },
    rule: {
      position: 'absolute',
      top: 0,
      left: ICON + GAP,
      right: 0,
      height: StyleSheet.hairlineWidth,
      backgroundColor: theme.colors.borderSoft,
    },
    dimmed: { opacity: theme.opacity.disabled },
    compactRow: { minHeight: 48, paddingVertical: 6 },
    compactSub: { fontFamily: theme.font.body, fontSize: 12, lineHeight: 17, marginTop: 0 },
    compactValue: { fontFamily: theme.font.bodyMedium, fontSize: 12 },
  })
);
