import { ChoiceRow } from '@/components/ChoiceRow';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { PrimaryButton } from '@/components/PrimaryButton';
import { ListCard } from '@/components/SummaryCard';
import { SCREEN } from '@/components/screenStyles';
import { theme } from '@/constants/theme';
import { EYEBROW, FIGURE, FIGURE_LABEL, FIGURE_SUB } from '@/constants/textStyles';
import { SoftLight } from '@/components/SoftLight';
import { homeInk } from '@/theme/ink';
import { withPressed } from '@/lib/pressed';
import { themedStyles } from '@/theme/themedStyles';
import type { BackupFrequency } from '@/db/settings';
import { BackupShield } from './BackupShield';
import type { backupStatus } from './backupStatus';

/**
 * First card on Backup & restore, on the logo’s sky: a large shield and what the status is, how many entries and how
 * big the latest backup is, and one big action (Back up now, or Choose folder while there is none).
 */
export function BackupStatusCard({
  status,
  latest,
  elsewhere,
  actionTitle,
  done,
  busy,
  onAction,
}: {
  status: ReturnType<typeof backupStatus>;
  /** The newest readable backup’s figures; shown only while the status is good. */
  latest?: { entries: number; size: string } | null;
  /** Where the last copy outside this phone stands. */
  elsewhere?: string | null;
  actionTitle: string;
  done: boolean;
  busy: boolean;
  onAction: () => void;
}) {
  const figures = status.tone === 'ok' && status.when && latest ? latest : null;
  const lines = figures ? (status.next ? [status.next] : []) : status.lines;
  return (
    <View style={styles.card}>
      <View style={styles.lead}>
        <SoftLight />
        {figures ? null : <BackupShield icon={status.icon} tone={status.tone} />}
        <Text style={figures ? styles.kicker : styles.title} accessibilityRole="header">
          {status.title}
        </Text>
        {figures && (
          <Text style={styles.when} numberOfLines={1} adjustsFontSizeToFit>
            {status.when}
          </Text>
        )}
        {lines.map((line) => (
          <Text key={line} style={[styles.line, status.failed && styles.lineFailed]}>
            {line}
          </Text>
        ))}
        {elsewhere && <Text style={styles.line}>{elsewhere}</Text>}
      </View>
      {figures && (
        <View style={styles.figures}>
          {[
            { value: String(figures.entries), label: figures.entries === 1 ? 'entry' : 'entries' },
            { value: figures.size, label: 'size' },
          ].map((figure, i) => (
            <View key={figure.label} accessible style={[styles.figure, i > 0 && styles.figureLine]}>
              <Text style={styles.figureLabel}>{figure.label}</Text>
              <Text style={styles.figureValue}>{figure.value}</Text>
            </View>
          ))}
        </View>
      )}
      <PrimaryButton
        title={actionTitle}
        done={done}
        onPress={onAction}
        disabled={busy}
        style={styles.action}
      />
    </View>
  );
}

const FREQUENCIES: { label: string; value: BackupFrequency }[] = [
  { label: 'Daily', value: 'daily' },
  { label: 'Weekly', value: 'weekly' },
  { label: 'Monthly', value: 'monthly' },
];
const EVERY: Record<string, string> = { Daily: 'day', Weekly: 'week', Monthly: 'month' };

/** How often Yume backs up on its own, and letting go of the folder. */
export function AutomaticBackupCard({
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
    <ListCard>
      <ChoiceRow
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
    </ListCard>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    card: { marginHorizontal: SCREEN.gutter, marginTop: 24 },
    lead: { alignItems: 'center' },
    kicker: FIGURE_LABEL,
    when: { ...FIGURE, fontFamily: theme.font.body, fontSize: 40, lineHeight: 50, marginTop: 4 },
    title: {
      fontFamily: theme.font.body,
      fontSize: 28,
      lineHeight: 36,
      letterSpacing: -0.6,
      marginTop: 8,
      marginBottom: 4,
      textAlign: 'center',
      color: homeInk.text,
    },
    line: { ...FIGURE_SUB },
    lineFailed: { color: theme.colors.expenseText },
    figures: { alignSelf: 'stretch', flexDirection: 'row', marginTop: 20 },
    figure: { flex: 1, minWidth: 0, alignItems: 'center', gap: 2 },
    figureLabel: { ...EYEBROW, letterSpacing: 1.6, color: homeInk.secondary },
    figureLine: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: homeInk.divider },
    figureValue: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 17,
      lineHeight: 24,
      textAlign: 'center',
      color: homeInk.text,
      fontVariant: ['tabular-nums'],
    },
    action: { alignSelf: 'stretch', marginTop: 20 },
    automaticFoot: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      minHeight: 44,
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
    small: { flexShrink: 1, fontFamily: theme.font.body, fontSize: 12, color: homeInk.secondary },
  })
);
