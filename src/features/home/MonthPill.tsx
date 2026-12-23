import { useState } from 'react';
import { Pressable, Animated, StyleSheet } from 'react-native';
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
 * Home's period control ("September ▾"): opens the period picker (Month | Year, a month grid, "This month").
 * `compact` is the smaller copy in the collapsed brand row: no calendar icon, shorter max width, same menu.
 * `line` is Home's month card: the period as a plain centred line between the card's arrows.
 */
export function MonthPill({
  cursor,
  onChange,
  compact,
  line,
}: {
  cursor: PeriodCursor;
  onChange: (next: PeriodCursor) => void;
  compact?: boolean;
  /** Home's month card: the period as a plain centred line ("December 2026 · Day 9 of 31"), no chip, no chevron. */
  line?: string;
}) {
  const [open, setOpen] = useState(false);
  const start = periodRange(cursor).start;

  const pick = (next: PeriodCursor) => {
    onChange(next);
    setOpen(false);
  };

  return (
    <>
      <PeriodButton
        compact={compact}
        line={line != null}
        label={
          line != null
            ? `${periodLabel(cursor)} · ${line}`
            : compact
              ? periodShortLabel(cursor)
              : periodLabel(cursor)
        }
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

export function PeriodButton({
  label,
  accessibilityLabel,
  onPress,
  compact,
  line,
}: {
  label: string;
  accessibilityLabel: string;
  onPress: () => void;
  compact?: boolean;
  line?: boolean;
}) {
  const { animatedStyle, onPressIn, onPressOut } = usePressScale(0.97);
  const stacked = useStacked();
  const iconOnly = compact && stacked && !line;
  return (
    <AnimatedPressable
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      hitSlop={line ? 4 : undefined}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={[
        styles.pill,
        compact && styles.pillCompact,
        iconOnly && styles.iconOnly,
        line && styles.pillLine,
        animatedStyle,
      ]}
    >
      {(!compact || iconOnly) && !line && (
        <Feather name="calendar" size={iconOnly ? 18 : 14} color={theme.colors.link} />
      )}
      {!iconOnly && (
        <Text
          style={[styles.pillText, compact && styles.pillTextCompact, line && styles.pillTextLine]}
          numberOfLines={1}
        >
          {label}
        </Text>
      )}
      {!iconOnly && !line && <Feather name="chevron-down" size={14} color={theme.colors.link} />}
    </AnimatedPressable>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      minHeight: HEADER.actionSize,
      paddingHorizontal: 12,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.colors.home.control,
      borderWidth: 1,
      borderColor: theme.colors.home.edge,
      maxWidth: 168,
    },
    pillText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.ink, flexShrink: 1 },
    iconOnly: { width: HEADER.actionSize, justifyContent: 'center', paddingHorizontal: 0 },
    pillCompact: { gap: 4, paddingHorizontal: 12, maxWidth: 140 },
    pillTextCompact: { fontFamily: theme.font.bodyMedium, fontSize: 12 },
    pillLine: {
      flex: 1,
      minHeight: 36,
      justifyContent: 'center',
      maxWidth: undefined,
      borderWidth: 0,
      backgroundColor: 'transparent',
    },
    pillTextLine: { fontFamily: theme.font.bodyBold, fontSize: 15, textAlign: 'center' },
  })
);
