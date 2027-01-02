import { useState } from 'react';
import { Pressable, Animated, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import Feather from '@expo/vector-icons/Feather';
import { theme } from '@/constants/theme';
import { useStacked } from '@/hooks/useStacked';
import { HEADER } from '@/components/headerMetrics';
import { usePressScale } from '@/hooks/usePressScale';
import { PeriodPicker } from '@/components/PeriodPicker';
import { PeriodCursor, periodLabel, periodRange, periodShortLabel } from '@/lib/period';
import { themedStyles } from '@/theme/themedStyles';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/**
 * Home's period control, the small pill ("Sept ▾") in its header: opens the period picker (Month | Year, a month grid,
 * "This month").
 */
export function MonthPill({
  cursor,
  onChange,
}: {
  cursor: PeriodCursor;
  onChange: (next: PeriodCursor) => void;
}) {
  const [open, setOpen] = useState(false);
  const start = periodRange(cursor).start;

  const pick = (next: PeriodCursor) => {
    onChange(next);
    setOpen(false);
  };

  return (
    <>
      {/* Always in words: nothing else on Home says which month its figures are for. */}
      <PeriodButton
        named
        label={periodShortLabel(cursor)}
        accessibilityLabel={`Change period, currently ${periodLabel(cursor)}`}
        onPress={() => setOpen(true)}
      />

      <PeriodPicker
        visible={open}
        onClose={() => setOpen(false)}
        today={new Date()}
        allowYear
        selected={{
          kind: cursor.granularity,
          year: Number(start.slice(0, 4)),
          month: Number(start.slice(5, 7)) - 1,
        }}
        onPickMonth={(y, m) => {
          const now = new Date();
          pick({ granularity: 'month', offset: (y - now.getFullYear()) * 12 + (m - now.getMonth()) });
        }}
        onPickYear={(y) => pick({ granularity: 'year', offset: y - new Date().getFullYear() })}
        onCurrent={(kind) => pick({ granularity: kind, offset: 0 })}
      />
    </>
  );
}

/** The period control's button alone: Activity's collapsed header uses it with its own picker. */
export function PeriodButton({
  label,
  accessibilityLabel,
  onPress,
  sub,
  named = false,
}: {
  label: string;
  /** A small second line: the period's total in Activity's collapsed header. */
  sub?: string;
  accessibilityLabel: string;
  onPress: () => void;
  /** Keeps its words at large text too, where it would otherwise be only a calendar icon. */
  named?: boolean;
}) {
  const { animatedStyle, onPressIn, onPressOut } = usePressScale(0.97);
  const stacked = useStacked();
  const iconOnly = stacked && !named;
  return (
    <AnimatedPressable
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      hitSlop={(HEADER.actionSize - HEADER.disc) / 2}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={[styles.pill, !!sub && styles.pillSub, iconOnly && styles.iconOnly, animatedStyle]}
    >
      {iconOnly ? (
        <Feather name="calendar" size={18} color={theme.colors.link} />
      ) : sub ? (
        <View style={styles.stack}>
          <Text style={styles.pillText} numberOfLines={1}>
            {label}
          </Text>
          <Text style={styles.subText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
            {sub}
          </Text>
        </View>
      ) : (
        <Text style={styles.pillText} numberOfLines={1}>
          {label}
        </Text>
      )}
      {!iconOnly && <Feather name="chevron-down" size={14} color={theme.colors.link} />}
    </AnimatedPressable>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    // Two short lines in the button's usual height, and narrow enough to sit beside the title.
    pillSub: { paddingHorizontal: 10 },
    stack: { flexShrink: 1, alignItems: 'center' },
    subText: {
      fontFamily: theme.font.body,
      fontSize: 11,
      lineHeight: 13,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textSecondary,
    },
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      // As tall as the header's discs; `hitSlop` gives it the rest of its touch area.
      minHeight: HEADER.disc,
      paddingHorizontal: 14,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.colors.surface,
      maxWidth: 140,
    },
    pillText: { fontFamily: theme.font.bodyMedium, fontSize: 12, color: theme.colors.ink, flexShrink: 1 },
    iconOnly: { width: HEADER.disc, justifyContent: 'center', paddingHorizontal: 0 },
  })
);
