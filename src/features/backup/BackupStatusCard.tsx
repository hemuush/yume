import { Pressable, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Text } from '@/components/Text';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SCREEN } from '@/components/screenStyles';
import { theme } from '@/constants/theme';
import { homeInk } from '@/features/home/homeInk';
import { withPressed } from '@/lib/pressed';
import { themedStyles } from '@/theme/themedStyles';
import type { BackupFrequency } from '@/db/settings';
import { BackupShield } from './BackupShield';
import type { backupStatus } from './backupStatus';

const FREQUENCIES: { label: string; value: BackupFrequency }[] = [
  { label: 'Day', value: 'daily' },
  { label: 'Week', value: 'weekly' },
  { label: 'Month', value: 'monthly' },
];

/**
 * First card on Backup & restore, the same washed card as Home and Loans: the shield and what the status is,
 * one big action (Back up now, or Choose folder while there is none), and the schedule as three chips with
 * Forget folder beside them.
 */
export function BackupStatusCard({
  status,
  hasFolder,
  actionTitle,
  done,
  busy,
  onAction,
  frequency,
  onChangeFrequency,
  onForget,
}: {
  status: ReturnType<typeof backupStatus>;
  hasFolder: boolean;
  actionTitle: string;
  done: boolean;
  busy: boolean;
  onAction: () => void;
  frequency: BackupFrequency;
  onChangeFrequency: (f: BackupFrequency) => void;
  onForget: () => void;
}) {
  return (
    <LinearGradient colors={[homeInk.panelTop, homeInk.panelBottom]} style={styles.card}>
      <View style={styles.head}>
        <BackupShield icon={status.icon} tone={status.tone} />
        <View style={styles.headText}>
          <Text style={styles.title}>{status.title}</Text>
          {status.lines.map((line) => (
            <Text key={line} style={[styles.line, status.failed && styles.lineFailed]}>
              {line}
            </Text>
          ))}
        </View>
      </View>
      <PrimaryButton
        title={actionTitle}
        done={done}
        onPress={onAction}
        disabled={busy}
        style={styles.action}
      />
      <View style={styles.schedule}>
        <Text style={styles.every}>Every</Text>
        <View style={styles.chips} accessibilityRole="radiogroup">
          {FREQUENCIES.map((f) => {
            const on = f.value === frequency;
            return (
              <Pressable
                key={f.value}
                onPress={() => onChangeFrequency(f.value)}
                disabled={busy}
                accessibilityRole="radio"
                accessibilityState={{ selected: on, disabled: busy }}
                accessibilityLabel={`Back up every ${f.label.toLowerCase()}`}
                hitSlop={{ top: 6, bottom: 6 }}
                style={withPressed([styles.chip, on && styles.chipOn, busy && styles.disabled])}
              >
                <Text style={[styles.chipText, on && styles.chipTextOn]}>{f.label}</Text>
              </Pressable>
            );
          })}
        </View>
        {hasFolder && (
          <Pressable
            onPress={onForget}
            disabled={busy}
            hitSlop={8}
            accessibilityRole="button"
            style={withPressed([styles.forget, busy && styles.disabled])}
          >
            <Text style={styles.forgetText} numberOfLines={1}>
              Forget folder
            </Text>
          </Pressable>
        )}
      </View>
      <Text style={styles.small}>Runs while Yume is open. Nothing leaves your phone.</Text>
    </LinearGradient>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    card: {
      marginHorizontal: SCREEN.gutter,
      padding: 14,
      borderRadius: 24,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      ...theme.shadow.card,
    },
    head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    headText: { flex: 1, minWidth: 0 },
    title: { fontFamily: theme.font.roundedBold, fontSize: 18, color: homeInk.text },
    line: { fontFamily: theme.font.body, fontSize: 13, lineHeight: 18, color: homeInk.secondary },
    lineFailed: { color: theme.colors.expenseText },
    action: { marginTop: 12 },
    schedule: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 8,
      marginTop: 12,
      paddingTop: 10,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: homeInk.divider,
    },
    every: { fontFamily: theme.font.body, fontSize: 13, color: homeInk.secondary },
    chips: { flexDirection: 'row', gap: 6, flexGrow: 1 },
    chip: {
      minHeight: 36,
      paddingHorizontal: 12,
      justifyContent: 'center',
      borderRadius: 18,
      backgroundColor: homeInk.chip,
    },
    chipOn: { backgroundColor: homeInk.link },
    chipText: { fontFamily: theme.font.bodyMedium, fontSize: 13, color: homeInk.link },
    chipTextOn: { color: theme.colors.surface },
    forget: { minHeight: 44, justifyContent: 'center' },
    forgetText: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 12.5,
      color: homeInk.secondary,
      textDecorationLine: 'underline',
    },
    disabled: { opacity: theme.opacity.disabled },
    small: { marginTop: 2, fontFamily: theme.font.body, fontSize: 12, color: homeInk.secondary },
  })
);
