import { View, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { badgeInk, IconBadge } from '@/components/IconBadge';
import { ROW_GAP, ROW_GLYPH } from '@/components/rowMetrics';
import { Text } from '@/components/Text';
import { PrimaryButton } from '@/components/PrimaryButton';
import { screenStyles as h } from '@/components/screenStyles';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';

/**
 * One saved backup, or the recovery snapshot, as a row: its mark, the date (with a Latest chip),
 * what is in it, and a pill to put it back. The recovery snapshot wears an amber mark so it never reads as a folder backup.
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
  /** A folder backup, newest first: where this one sits in the list. */
  timeline?: { first: boolean; last: boolean };
}) {
  return (
    <View style={styles.row}>
      {(divider || (!!timeline && !timeline.first)) && <View style={h.rowRule} />}
      {timeline ? (
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <IconBadge>
            <Feather
              name="file"
              size={ROW_GLYPH}
              color={timeline.first ? badgeInk() : theme.colors.textSecondary}
            />
          </IconBadge>
        </View>
      ) : (
        recovery && (
          <IconBadge tone="warn">
            <Feather name="rotate-ccw" size={ROW_GLYPH} color={badgeInk('warn')} />
          </IconBadge>
        )
      )}
      <View style={styles.text}>
        <Text style={styles.title}>{title}</Text>
        {/* The chip sits under the date, so it never cuts the time off on a narrow phone. */}
        <View style={styles.meta}>
          <Text style={styles.sub}>{sub}</Text>
          {latest && <Text style={styles.latestText}>Latest</Text>}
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
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      columnGap: ROW_GAP,
      minHeight: 52,
      paddingVertical: theme.space.row,
    },
    text: { flex: 1, minWidth: 0 },
    meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 6 },
    title: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      lineHeight: 20,
      color: theme.colors.textPrimary,
    },
    sub: { fontFamily: theme.font.body, fontSize: 11, lineHeight: 16, color: theme.colors.textSecondary },
    latestText: {
      fontFamily: theme.font.bodyBold,
      fontSize: 11,
      lineHeight: 16,
      color: theme.colors.incomeText,
    },
  })
);
