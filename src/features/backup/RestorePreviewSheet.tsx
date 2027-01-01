import { View, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import Feather from '@expo/vector-icons/Feather';
import { ModalSheet } from '@/components/ModalSheet';
import { PrimaryButton } from '@/components/PrimaryButton';
import { tile } from '@/components/screenStyles';
import { BackupSummary } from '@/lib/backup';
import { EYEBROW } from '@/constants/textStyles';
import { theme } from '@/constants/theme';
import { dayMonthYear } from '@/lib/dateLabels';
import { formatWhen } from './backupStatus';
import { themedStyles } from '@/theme/themedStyles';

export interface RestorePreview {
  exportedAt: string;
  backup: BackupSummary;
  current: BackupSummary;
  /** Entries saved on the phone after the backup was made — gone after restoring it. */
  lostCount: number;
}

const noop = () => {};

const dayLabel = (iso: string | null) => (iso ? dayMonthYear(iso) : '—');

function describe(s: BackupSummary): string {
  const entries = `${s.entries} ${s.entries === 1 ? 'entry' : 'entries'}`;
  const latest = s.lastEntryDate ? `, the latest on ${dayLabel(s.lastEntryDate)}` : '';
  const accounts = `${s.accounts} account${s.accounts === 1 ? '' : 's'}`;
  const loans = `${s.loans} loan${s.loans === 1 ? '' : 's'}`;
  return `${entries}${latest} · ${accounts} · ${loans}`;
}

/**
 * Shown before any restore replaces data: backup contents vs what's on the phone, and how many current entries
 * would be lost. A copy of today's data is kept first, so the restore can be undone.
 */
export function RestorePreviewSheet({
  preview,
  busy,
  onCancel,
  onRestore,
}: {
  preview: RestorePreview | null;
  busy: boolean;
  onCancel: () => void;
  onRestore: () => void;
}) {
  if (!preview) return null;
  // A backup file with no (or a garbled) export time still previews — it just doesn't say when it was made.
  const exported = new Date(preview.exportedAt);
  const made = Number.isNaN(exported.getTime()) ? null : formatWhen(preview.exportedAt);
  return (
    <ModalSheet
      dismissible={!busy}
      visible
      title="Restore preview"
      // Backdrop, ✕ and Android back do nothing while the restore is running.
      onClose={busy ? noop : onCancel}
      scrollable
      footer={
        <PrimaryButton
          title={busy ? 'Restoring…' : 'Restore this backup'}
          onPress={onRestore}
          disabled={busy}
        />
      }
    >
      {/* The backup: when it was made and what is in it, then what is on the phone now. */}
      <View style={styles.card}>
        <View style={styles.row}>
          <Text style={styles.label}>Restore</Text>
          <Text style={styles.title}>{made ? `Backup from ${made}` : 'Backup date unknown'}</Text>
          <Text style={styles.value}>{describe(preview.backup)}</Text>
        </View>
        <View style={[styles.row, styles.rule]}>
          <Text style={styles.label}>On your phone now</Text>
          <Text style={styles.value}>{describe(preview.current)}</Text>
        </View>
      </View>
      <View style={styles.note}>
        <Feather
          name={!made || preview.lostCount > 0 ? 'alert-triangle' : 'check-circle'}
          size={14}
          color={!made || preview.lostCount > 0 ? theme.colors.expenseText : theme.colors.incomeText}
        />
        <Text style={[styles.noteText, (!made || preview.lostCount > 0) && styles.noteWarn]}>
          {preview.lostCount > 0
            ? `${preview.lostCount} ${preview.lostCount === 1 ? 'entry' : 'entries'} on this phone will be removed because the backup doesn’t include ${preview.lostCount === 1 ? 'it' : 'them'}. `
            : 'The backup includes all current entries. Later edits may be replaced. '}
          {!made ? 'The backup date couldn’t be verified. ' : null}Yume will try to save a recovery snapshot
          before restoring.
        </Text>
      </View>
    </ModalSheet>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    card: tile(),
    row: { paddingTop: 12, paddingBottom: 14, gap: 4 },
    rule: { borderTopWidth: 1, borderTopColor: theme.colors.borderSoft },
    label: { ...EYEBROW, lineHeight: 16, color: theme.colors.textSecondary },
    title: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 17,
      lineHeight: 24,
      color: theme.colors.textPrimary,
    },
    value: { fontFamily: theme.font.body, fontSize: 13, lineHeight: 19, color: theme.colors.textSecondary },
    note: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', marginTop: 14, marginBottom: 4 },
    noteText: {
      flex: 1,
      fontFamily: theme.font.body,
      fontSize: 13,
      lineHeight: 19,
      color: theme.colors.textSecondary,
    },
    noteWarn: { color: theme.colors.expenseText },
  })
);
