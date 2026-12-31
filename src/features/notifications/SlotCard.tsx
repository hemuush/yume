import { memo } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { ToggleSwitch } from '@/components/ToggleSwitch';
import { screenStyles as h } from '@/components/screenStyles';
import { theme } from '@/constants/theme';
import { withPressedTint } from '@/lib/pressed';
import { useAccent } from '@/theme/AccentContext';
import {
  TIME_RANGES,
  TIME_STEP_MINUTES,
  TimeSlotKind,
  formatSlotTime,
  slotRangeLabel,
} from '@/lib/notificationTimes';
import { themedStyles } from '@/theme/themedStyles';

const NAMES: Record<TimeSlotKind, string> = { morning: 'Morning', evening: 'Evening' };

/**
 * One of the day's two notification times: its name and switch, then its time with a button to move
 * it 30 minutes either way, and the range it can sit in. The time stays on screen (dimmed) while it is off.
 */
export const SlotCard = memo(function SlotCard({
  kind,
  sub,
  on,
  minutes,
  onToggle,
  onChange,
}: {
  kind: TimeSlotKind;
  sub: string;
  on: boolean;
  minutes: number;
  onToggle: (on: boolean) => void;
  onChange: (minutes: number) => void;
}) {
  const { accent } = useAccent();
  const { min, max } = TIME_RANGES[kind];
  const name = NAMES[kind];
  const earlier = minutes <= min;
  const later = minutes >= max;
  return (
    <View style={styles.card} testID={`${kind}-slot`}>
      <View style={styles.head}>
        <View style={styles.icon}>
          <Feather
            name={kind === 'morning' ? 'sun' : 'bell'}
            size={18}
            color={kind === 'morning' ? theme.colors.warnInk : theme.colors.link}
          />
        </View>
        <View style={h.mid}>
          <Text style={styles.name}>{name}</Text>
          <Text style={styles.sub}>{sub}</Text>
        </View>
        <ToggleSwitch accessibilityLabel={name} value={on} onChange={onToggle} />
      </View>
      <View style={[styles.time, !on && styles.off]}>
        <Pressable
          style={withPressedTint(accent, styles.step)}
          disabled={earlier}
          onPress={() => onChange(minutes - TIME_STEP_MINUTES)}
          accessibilityRole="button"
          accessibilityLabel={`${name} time 30 minutes earlier`}
          accessibilityState={{ disabled: earlier }}
        >
          <Feather name="minus" size={16} color={earlier ? theme.colors.textMuted : theme.colors.ink} />
        </Pressable>
        {/* Read out as − or + moves it: the buttons themselves say only which way. */}
        <Text style={styles.clock} numberOfLines={1} accessibilityLiveRegion="polite">
          {formatSlotTime(minutes)}
        </Text>
        <Pressable
          style={withPressedTint(accent, styles.step)}
          disabled={later}
          onPress={() => onChange(minutes + TIME_STEP_MINUTES)}
          accessibilityRole="button"
          accessibilityLabel={`${name} time 30 minutes later`}
          accessibilityState={{ disabled: later }}
        >
          <Feather name="plus" size={16} color={later ? theme.colors.textMuted : theme.colors.ink} />
        </Pressable>
      </View>
      <Text style={styles.range}>{slotRangeLabel(kind)}</Text>
    </View>
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    card: { paddingVertical: 12, gap: 8 },
    head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    name: {
      fontFamily: theme.font.bodyMedium,
      fontSize: theme.typeSize.row,
      color: theme.colors.textPrimary,
    },
    icon: { width: 30, alignItems: 'center' },
    sub: { fontFamily: theme.font.body, fontSize: 11, lineHeight: 16, color: theme.colors.textSecondary },
    // Under the name, past the icon.
    time: { flexDirection: 'row', alignItems: 'center', gap: 12, marginStart: 38 },
    off: { opacity: theme.opacity.disabled },
    step: {
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: theme.colors.borderSoft,
    },
    clock: {
      flexShrink: 1,
      fontFamily: theme.font.bodyMedium,
      fontVariant: ['tabular-nums'],
      fontSize: 17,
      minWidth: 88,
      color: theme.colors.textPrimary,
      textAlign: 'center',
    },
    range: {
      fontFamily: theme.font.body,
      fontSize: 11,
      lineHeight: 16,
      marginStart: 38,
      color: theme.colors.textSecondary,
    },
  })
);
