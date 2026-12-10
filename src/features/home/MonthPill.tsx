import { useState } from 'react';
import { Pressable, Animated, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import Feather from '@expo/vector-icons/Feather';
import { theme } from '@/constants/theme';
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
  const { animatedStyle, onPressIn, onPressOut } = usePressScale(0.97);

  const pick = (next: PeriodCursor) => {
    onChange(next);
    setOpen(false);
  };

  return (
    <>
      <AnimatedPressable
        onPress={() => setOpen(true)}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        accessibilityRole="button"
        accessibilityLabel={`Change period, currently ${periodLabel(cursor)}`}
        style={[styles.pill, compact && styles.pillCompact, line != null && styles.pillLine, animatedStyle]}
      >
        {!compact && line == null && <Feather name="calendar" size={14} color={theme.colors.link} />}
        <Text
          style={[styles.pillText, compact && styles.pillTextCompact, line != null && styles.pillTextLine]}
          numberOfLines={1}
        >
          {line != null
            ? `${periodLabel(cursor)} · ${line}`
            : compact
              ? periodShortLabel(cursor)
              : periodLabel(cursor)}
        </Text>
        {line == null && <Feather name="chevron-down" size={14} color={theme.colors.link} />}
      </AnimatedPressable>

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

const styles = themedStyles(() =>
  StyleSheet.create({
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      minHeight: 44,
      paddingHorizontal: 12,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.colors.home.control,
      borderWidth: 1,
      borderColor: theme.colors.home.edge,
      maxWidth: 168,
    },
    pillText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: theme.colors.ink, flexShrink: 1 },
    pillCompact: { gap: 4, paddingHorizontal: 12, maxWidth: 140 },
    pillTextCompact: { fontFamily: theme.font.bodyMedium, fontSize: 12 },
    pillLine: {
      flex: 1,
      justifyContent: 'center',
      maxWidth: undefined,
      borderWidth: 0,
      backgroundColor: 'transparent',
    },
    pillTextLine: { fontFamily: theme.font.bodyBold, fontSize: 15, textAlign: 'center' },
  })
);
