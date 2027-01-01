import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { theme } from '@/constants/theme';
import { FIRST_FILL } from '@/lib/color';
import { themedStyles } from '@/theme/themedStyles';
import { Text } from './Text';

/**
 * One day of a calendar that marks what a day holds: its number, on a disc of sky when the day is picked and bold when it
 * is today, with the day's mark (see `DayBead`) in the room under it.
 */
export function DayFace({
  day,
  today = false,
  picked = false,
  faint = false,
  children,
}: {
  day: number;
  today?: boolean;
  picked?: boolean;
  /** A day still to come that holds nothing. */
  faint?: boolean;
  children?: ReactNode;
}) {
  return (
    <>
      <View
        style={[
          styles.circle,
          // Always a background, even for a plain day (a 1 % tint nobody can see): on Android a view that gets its first
          // background after it was drawn loses its rounded corners and shows a square.
          { backgroundColor: picked ? theme.colors.picked : FIRST_FILL },
        ]}
      >
        <Text style={[styles.day, faint && styles.faint, today && styles.today, picked && styles.picked]}>
          {day}
        </Text>
      </View>
      <View style={styles.mark}>{children}</View>
    </>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    // Grows with large text, so a two-digit date never breaks inside it.
    circle: {
      minWidth: 32,
      minHeight: 32,
      borderRadius: theme.radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    day: {
      fontFamily: theme.font.body,
      fontSize: 13,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textPrimary,
    },
    faint: { color: theme.colors.textMuted, opacity: 0.55 },
    today: { fontFamily: theme.font.bodyBold },
    picked: { fontFamily: theme.font.bodyBold, color: theme.colors.onPicked },
    mark: { height: 12, alignItems: 'center', justifyContent: 'center' },
  })
);
