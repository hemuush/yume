import { ChoiceRow } from '@/components/ChoiceRow';
import { Pressable, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Text } from '@/components/Text';
import { PrimaryButton } from '@/components/PrimaryButton';
import { ListCard } from '@/components/SummaryCard';
import { SCREEN } from '@/components/screenStyles';
import { theme } from '@/constants/theme';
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
  const lines = figures ? [status.when!, ...(status.next ? [status.next] : [])] : status.lines;
  return (
    <LinearGradient colors={[theme.colors.home.selected, theme.colors.primaryTint]} style={styles.card}>
      <BackupShield icon={status.icon} tone={status.tone} />
      <Text style={styles.title} accessibilityRole="header">
        {status.title}
      </Text>
      {lines.map((line) => (
        <Text key={line} style={[styles.line, status.failed && styles.lineFailed]}>
          {line}
        </Text>
      ))}
      {elsewhere && <Text style={styles.line}>{elsewhere}</Text>}
      {figures && (
        <View style={styles.figures}>
          {[
            { value: String(figures.entries), label: figures.entries === 1 ? 'entry' : 'entries' },
            { value: figures.size, label: 'size' },
          ].map((figure, i) => (
            <View key={figure.label} accessible style={[styles.figure, i > 0 && styles.figureLine]}>
              <Text style={styles.figureValue}>{figure.value}</Text>
              <Text style={styles.line}>{figure.label}</Text>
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
    </LinearGradient>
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
    <ListCard style={styles.automatic}>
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
    card: {
      marginHorizontal: SCREEN.gutter,
      marginTop: theme.layout.screenTopGap,
      padding: 14,
      alignItems: 'center',
      borderRadius: theme.radius.xl,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      ...theme.shadow.card,
    },
    title: {
      fontFamily: theme.font.roundedBold,
      fontSize: 22,
      marginTop: 4,
      textAlign: 'center',
      color: homeInk.text,
    },
    line: {
      fontFamily: theme.font.body,
      fontSize: 13,
      lineHeight: 18,
      textAlign: 'center',
      color: homeInk.secondary,
    },
    lineFailed: { color: theme.colors.expenseText },
    figures: {
      alignSelf: 'stretch',
      flexDirection: 'row',
      marginTop: 10,
      paddingVertical: 8,
      borderRadius: theme.radius.lg,
      backgroundColor: theme.colors.home.surface,
    },
    figure: { flex: 1, minWidth: 0 },
    figureLine: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: homeInk.divider },
    figureValue: {
      fontFamily: theme.font.bodyBold,
      fontSize: 15,
      textAlign: 'center',
      color: homeInk.text,
      fontVariant: ['tabular-nums'],
    },
    action: { alignSelf: 'stretch', marginTop: 10, borderRadius: theme.radius.pill },
    automatic: { paddingHorizontal: 12, paddingTop: 12, paddingBottom: 4 },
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
      fontFamily: theme.font.bodyMedium,
      fontSize: 12,
      color: homeInk.link,
    },
    disabled: { opacity: theme.opacity.disabled },
    small: { flexShrink: 1, fontFamily: theme.font.body, fontSize: 12, color: homeInk.secondary },
  })
);
