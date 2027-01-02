import { ChoiceRow } from '@/components/ChoiceRow';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { PrimaryButton } from '@/components/PrimaryButton';
import { ListCard } from '@/components/SummaryCard';
import { IconBadge, badgeInk, type BadgeTone } from '@/components/IconBadge';
import MaterialCommunityIcons from '@/components/MaterialCommunityIcons';
import { theme } from '@/constants/theme';
import { withPressed } from '@/lib/pressed';
import { plural } from '@/lib/plural';
import { themedStyles } from '@/theme/themedStyles';
import type { BackupFrequency } from '@/db/settings';
import type { backupStatus } from './backupStatus';

const TONES: Record<ReturnType<typeof backupStatus>['tone'], BadgeTone> = {
  ok: 'good',
  failed: 'bad',
  waiting: 'warn',
};

/**
 * First card on Backup & restore: a badge and what the status is, when the latest backup was and how big, where a copy
 * outside this phone stands, and one big action (Back up now, or Choose folder while there is none). What is put in as
 * `children` (the schedule) sits at the foot of the same card.
 */
export function BackupStatusCard({
  status,
  latest,
  elsewhere,
  onlyHere,
  actionTitle,
  done,
  busy,
  onAction,
  children,
}: {
  status: ReturnType<typeof backupStatus>;
  /** The newest readable backup’s figures; shown only while the status is good. */
  latest?: { entries: number; size: string } | null;
  /** Where the last copy outside this phone stands. */
  elsewhere?: string | null;
  /** No copy outside this phone yet: the line about it is a warning. */
  onlyHere?: boolean;
  actionTitle: string;
  done: boolean;
  busy: boolean;
  onAction: () => void;
  children?: React.ReactNode;
}) {
  const figures = status.tone === 'ok' && status.when && latest ? latest : null;
  const lines = figures
    ? [
        `${status.when} · ${plural(figures.entries, 'entry', 'entries')} · ${figures.size}`,
        ...(status.next ? [status.next] : []),
      ]
    : status.lines;
  const tone = TONES[status.tone];
  return (
    <ListCard style={styles.card}>
      <View style={styles.lead}>
        <IconBadge tone={tone} size={40}>
          <MaterialCommunityIcons name={status.icon} size={20} color={badgeInk(tone)} />
        </IconBadge>
        <View style={styles.copy}>
          <Text style={styles.title} accessibilityRole="header">
            {status.title}
          </Text>
          {lines.map((line) => (
            <Text key={line} style={[styles.line, status.failed && styles.lineFailed]}>
              {line}
            </Text>
          ))}
        </View>
      </View>
      {elsewhere && <Text style={[styles.elsewhere, onlyHere && styles.onlyHere]}>{elsewhere}</Text>}
      <PrimaryButton
        title={actionTitle}
        done={done}
        onPress={onAction}
        disabled={busy}
        style={styles.action}
      />
      {children}
    </ListCard>
  );
}

const FREQUENCIES: { label: string; value: BackupFrequency }[] = [
  { label: 'Daily', value: 'daily' },
  { label: 'Weekly', value: 'weekly' },
  { label: 'Monthly', value: 'monthly' },
];
const EVERY: Record<string, string> = { Daily: 'day', Weekly: 'week', Monthly: 'month' };

/** How often Yume backs up on its own, and letting go of the folder. */
export function AutomaticBackup({
  hasFolder,
  busy,
  frequency,
  onChangeFrequency,
  onForget,
}: {
  hasFolder: boolean;
  busy: boolean;
  frequency: BackupFrequency;
  onChangeFrequency: (f: BackupFrequency) => void;
  onForget: () => void;
}) {
  return (
    <View style={styles.automatic}>
      <Text style={styles.caption} accessibilityRole="header">
        Back up automatically
      </Text>
      <ChoiceRow
        onTile
        label="Backup frequency"
        options={FREQUENCIES}
        value={frequency}
        onChange={onChangeFrequency}
        describe={(name) => `Back up every ${EVERY[name]}`}
        disabled={busy}
      />
      <View style={styles.automaticFoot}>
        <Text style={styles.small}>Runs while Yume is open. Nothing leaves your phone.</Text>
        {hasFolder && (
          <Pressable
            onPress={onForget}
            disabled={busy}
            hitSlop={8}
            accessibilityRole="button"
            style={withPressed([styles.forget, busy && styles.disabled])}
          >
            <Text style={styles.forgetText}>Forget folder</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    card: { paddingVertical: 14, gap: 0 },
    lead: { flexDirection: 'row', alignItems: 'center', columnGap: 12 },
    copy: { flex: 1, minWidth: 0 },
    title: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      lineHeight: 20,
      color: theme.colors.textPrimary,
    },
    line: { fontFamily: theme.font.body, fontSize: 12, lineHeight: 17, color: theme.colors.textSecondary },
    lineFailed: { color: theme.colors.expenseText },
    elsewhere: {
      marginTop: 10,
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 17,
      color: theme.colors.textSecondary,
    },
    onlyHere: { color: theme.colors.warnInk },
    action: { alignSelf: 'stretch', marginTop: 12 },
    automatic: {
      marginTop: 14,
      paddingTop: 12,
      borderTopWidth: 1,
      borderTopColor: theme.colors.borderSoft,
    },
    caption: {
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 17,
      marginBottom: 6,
      color: theme.colors.textSecondary,
    },
    automaticFoot: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      columnGap: 8,
      marginTop: 4,
    },
    forget: {
      maxWidth: '100%',
      minHeight: 44,
      justifyContent: 'center',
      paddingHorizontal: 4,
    },
    forgetText: {
      fontFamily: theme.font.bodyBold,
      fontSize: 13,
      color: theme.colors.expenseText,
    },
    disabled: { opacity: theme.opacity.disabled },
    small: {
      flexShrink: 1,
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 17,
      paddingVertical: 8,
      color: theme.colors.textMuted,
    },
  })
);
