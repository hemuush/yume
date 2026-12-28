import { View, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Text } from '@/components/Text';
import { PrimaryButton } from '@/components/PrimaryButton';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';

/**
 * One saved backup, or the recovery snapshot, as a slim row: its point on the line, the date (with a Latest chip),
 * what is in it, and a pill to put it back. The recovery snapshot wears an amber tile so it never reads as a folder backup.
 */
export function BackupRow({
  title,
  sub,
  note,
  latest,
  recovery,
  action,
  actionLabel,
  accessibilityLabel,
  busy,
  disabled,
  onPress,
  divider,
  timeline,
}: {
  title: string;
  sub: string;
  note?: string;
  latest?: boolean;
  recovery?: boolean;
  action: string;
  actionLabel?: string;
  accessibilityLabel: string;
  busy?: boolean;
  disabled?: boolean;
  onPress?: () => void;
  divider?: boolean;
  /** A folder backup drawn as a point on a line, newest first: where this one sits on it. */
  timeline?: { first: boolean; last: boolean };
}) {
  return (
    <View style={[styles.row, divider && styles.divider]}>
      {timeline ? (
        <View style={styles.rail} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <View style={[styles.stem, timeline.first && styles.hidden]} />
          <View style={[styles.dot, timeline.first && styles.dotLatest]} />
          <View style={[styles.stem, timeline.last && styles.hidden]} />
        </View>
      ) : (
        recovery && (
          <View style={styles.tile}>
            <Feather name="rotate-ccw" size={17} color={theme.colors.warnInk} />
          </View>
        )
      )}
      <View style={[styles.text, !!timeline && styles.textTimeline]}>
        <View style={styles.when}>
          <Text style={styles.title} numberOfLines={1}>
            {title}
          </Text>
        </View>
        {/* The chip sits under the date, so it never cuts the time off on a narrow phone. */}
        <View style={styles.meta}>
          <Text style={styles.sub}>{sub}</Text>
          {latest && (
            <View style={styles.latest}>
              <Text style={styles.latestText}>Latest</Text>
            </View>
          )}
        </View>
        {note ? <Text style={styles.sub}>{note}</Text> : null}
      </View>
      {onPress && (
        <PrimaryButton
          compact
          variant="secondary"
          title={busy ? (actionLabel ?? action) : action}
          accessibilityLabel={accessibilityLabel}
          onPress={onPress}
          disabled={disabled}
        />
      )}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14 },
    divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.borderSoft },
    rail: { width: 36, alignSelf: 'stretch', alignItems: 'center' },
    stem: { flex: 1, width: 2, backgroundColor: theme.colors.home.selected },
    hidden: { opacity: 0 },
    dot: { width: 12, height: 12, borderRadius: 6, backgroundColor: theme.colors.primary },
    dotLatest: { backgroundColor: theme.colors.incomeText },
    textTimeline: { paddingVertical: 10 },
    tile: {
      marginVertical: 10,
      width: 36,
      height: 36,
      borderRadius: theme.radius.md,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.idGold,
    },
    text: { flex: 1, minWidth: 0 },
    when: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 6 },
    title: {
      flexShrink: 1,
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      color: theme.colors.textPrimary,
    },
    sub: { fontFamily: theme.font.body, fontSize: 12, color: theme.colors.textSecondary },
    latest: {
      paddingHorizontal: 7,
      paddingVertical: 2,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.colors.idSage,
    },
    latestText: { fontFamily: theme.font.bodyBold, fontSize: 12, color: theme.colors.incomeText },
  })
);
