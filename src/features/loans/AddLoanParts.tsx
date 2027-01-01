import { View, Pressable, StyleSheet } from 'react-native';
import MaterialCommunityIcons from '@/components/MaterialCommunityIcons';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { useFontScale } from '@/hooks/useFontScale';
import { HEADER } from '@/components/headerMetrics';
import { badgeInk, IconBadge } from '@/components/IconBadge';
import { ROW_GLYPH } from '@/components/rowMetrics';
import type { McIconName } from '@/components/iconName';
import { tile } from '@/components/screenStyles';
import { themedStyles } from '@/theme/themedStyles';

export interface Option<T extends string> {
  value: T;
  title: string;
  sub: string;
  icon: string;
}

/**
 * Two big choices side by side, for a decision that deserves a line of explanation. Past the reflow text size
 * each is half a phone's width, too narrow for "borrowed", so they sit one above the other.
 */
export function OptionCards<T extends string>({
  options,
  value,
  onChange,
}: {
  options: Option<T>[];
  value: T;
  onChange: (next: T) => void;
}) {
  const stacked = useFontScale() > theme.accessibility.reflowFontScale;
  return (
    <View accessibilityRole="radiogroup" style={[styles.row, stacked && styles.rowStacked]}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected: active, checked: active }}
            style={({ pressed }) => [
              styles.card,
              !stacked && styles.cardShared,
              active && styles.cardActive,
              pressed && styles.pressed,
            ]}
          >
            <View style={!stacked && styles.head}>
              {/* On the picked sky the badge turns white. */}
              <IconBadge fill={active ? theme.colors.surface : undefined}>
                <MaterialCommunityIcons name={o.icon as McIconName} size={ROW_GLYPH} color={badgeInk()} />
              </IconBadge>
              {active && !stacked && (
                <MaterialCommunityIcons name="check" size={18} color={theme.colors.onPicked} />
              )}
            </View>
            <View style={stacked && styles.copy}>
              <Text style={[styles.title, active && styles.titleActive]}>{o.title}</Text>
              <Text style={[styles.sub, active && styles.subActive]}>{o.sub}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** The discs are smaller than a full touch target: the rest of it lies around them. */
const STEP_SLOP = (48 - HEADER.disc) / 2;

/** A whole-number count with − and + buttons, kept between 0 and `max`. */
export function CountStepper({
  value,
  max,
  onChange,
  label,
}: {
  value: number;
  max: number;
  onChange: (next: number) => void;
  label: string;
}) {
  const step = (delta: number) => {
    const next = Math.min(max, Math.max(0, value + delta));
    if (next !== value) {
      haptics.tap();
      onChange(next);
    }
  };
  return (
    <View style={styles.stepper}>
      <Pressable
        onPress={() => step(-1)}
        disabled={value <= 0}
        accessibilityRole="button"
        accessibilityLabel={`Fewer ${label}`}
        hitSlop={STEP_SLOP}
        style={({ pressed }) => [styles.stepBtn, value <= 0 && styles.stepOff, pressed && styles.pressed]}
      >
        <MaterialCommunityIcons name="minus" size={18} color={theme.colors.textPrimary} />
      </Pressable>
      <Text style={styles.count} accessibilityLiveRegion="polite">
        {value}
      </Text>
      <Pressable
        onPress={() => step(1)}
        disabled={value >= max}
        accessibilityRole="button"
        accessibilityLabel={`More ${label}`}
        hitSlop={STEP_SLOP}
        style={({ pressed }) => [styles.stepBtn, value >= max && styles.stepOff, pressed && styles.pressed]}
      >
        <MaterialCommunityIcons name="plus" size={18} color={theme.colors.textPrimary} />
      </Pressable>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    row: { flexDirection: 'row', gap: 8, marginBottom: 12 },
    rowStacked: { flexDirection: 'column' },
    // Shared only side by side: in a column a zero flex basis has no height to share.
    cardShared: { flex: 1, flexDirection: 'column', alignItems: 'stretch', justifyContent: 'flex-start' },
    head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    card: { ...tile(), flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 12 },
    // Picked: filled with the sky, as a picked tab or chip is.
    cardActive: { backgroundColor: theme.colors.picked },
    pressed: { opacity: theme.opacity.pressed },
    copy: { flex: 1, minWidth: 0 },
    title: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      lineHeight: 20,
      color: theme.colors.textPrimary,
    },
    titleActive: { color: theme.colors.onPicked },
    sub: { fontFamily: theme.font.body, fontSize: 11, lineHeight: 16, color: theme.colors.textSecondary },
    subActive: { color: theme.colors.onPicked },
    stepper: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      marginBottom: 14,
    },
    stepBtn: {
      width: HEADER.disc,
      height: HEADER.disc,
      borderRadius: HEADER.disc / 2,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.surface,
    },
    stepOff: { opacity: theme.opacity.limit },
    count: {
      minWidth: 48,
      textAlign: 'center',
      fontFamily: theme.font.bodyBold,
      fontVariant: ['tabular-nums'],
      fontSize: 22,
      color: theme.colors.textPrimary,
    },
  })
);
