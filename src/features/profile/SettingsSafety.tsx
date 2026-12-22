import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { withPressed } from '@/lib/pressed';
import { themedStyles } from '@/theme/themedStyles';
import { useStacked } from '@/hooks/useStacked';
import { homeInk } from '@/features/home/homeInk';

/**
 * The card Settings opens with: whether the data is safe (the last backup), one button to back up, and three quiet
 * chips for the privacy choices. It turns amber with a coral button when a backup is due, failed or missing.
 */
export const SettingsSafety = memo(function SettingsSafety({
  backupLoaded,
  attention,
  failed,
  sub,
  lockOn,
  amountsHidden,
  alertsOn,
  alertsTotal,
}: {
  backupLoaded: boolean;
  /** A backup is stale, failed or missing. */
  attention: boolean;
  failed: boolean;
  sub: string;
  lockOn: boolean;
  amountsHidden: boolean;
  alertsOn: number | null;
  alertsTotal: number;
}) {
  const stacked = useStacked('early');
  const due = backupLoaded && (attention || failed);
  const title = !backupLoaded
    ? 'Checking your backup'
    : failed
      ? 'Backup failed'
      : due
        ? 'Back up soon'
        : 'Your data is safe';
  const chips = [
    { text: lockOn ? 'App lock on' : 'App lock off', good: lockOn, warn: !lockOn },
    { text: amountsHidden ? 'Amounts hidden' : 'Amounts shown' },
    ...(alertsOn == null ? [] : [{ text: `${alertsOn} of ${alertsTotal} alerts` }]),
  ] as { text: string; good?: boolean; warn?: boolean }[];
  return (
    <View style={styles.card}>
      <View style={[styles.top, stacked && styles.topStacked]}>
        <View style={[styles.disc, !backupLoaded && styles.checking, due && styles.discDue]}>
          <MaterialCommunityIcons
            name={!backupLoaded ? 'shield-outline' : due ? 'shield-alert-outline' : 'shield-check-outline'}
            size={22}
            color={!backupLoaded ? theme.colors.link : due ? theme.colors.warnInk : theme.colors.incomeText}
          />
        </View>
        <View style={styles.copy}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.sub}>{sub}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={due ? 'Back up now' : 'Back up'}
          onPress={() => router.push('/backup')}
          style={withPressed([styles.button, stacked && styles.buttonStacked, due && styles.buttonDue])}
        >
          <Text style={[styles.buttonText, due && styles.buttonDueText]}>
            {due ? 'Back up now' : 'Back up'}
          </Text>
        </Pressable>
      </View>
      <View style={styles.chips}>
        {chips.map((chip) => (
          <View
            key={chip.text}
            style={[styles.chip, chip.good && styles.chipGood, chip.warn && styles.chipWarn]}
          >
            <Text
              style={[styles.chipText, chip.good && styles.chipGoodText, chip.warn && styles.chipWarnText]}
            >
              {chip.text}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    card: {
      marginHorizontal: 16,
      marginTop: 8,
      paddingHorizontal: 14,
      paddingVertical: 12,
      gap: 8,
      borderRadius: 24,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      backgroundColor: theme.colors.home.surface,
      ...theme.shadow.card,
    },
    top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    topStacked: { flexWrap: 'wrap' },
    buttonStacked: { width: '100%' },
    disc: {
      width: 44,
      height: 44,
      borderRadius: 15,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.incomeTint,
    },
    checking: { backgroundColor: theme.colors.primaryTint },
    discDue: { backgroundColor: theme.colors.goldTint },
    copy: { flexGrow: 1, flexShrink: 1, flexBasis: 140, minWidth: 0 },
    title: { fontFamily: theme.font.bodyBold, fontSize: 17, lineHeight: 22, color: theme.colors.textPrimary },
    sub: { fontFamily: theme.font.body, fontSize: 12.5, lineHeight: 17, color: theme.colors.textSecondary },
    button: {
      minHeight: 44,
      paddingHorizontal: 12,
      borderRadius: 22,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: homeInk.chip,
    },
    buttonDue: { backgroundColor: theme.colors.coral },
    buttonText: { fontFamily: theme.font.bodyBold, fontSize: 13.5, color: homeInk.link },
    buttonDueText: { color: theme.colors.onFlat },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    chip: {
      maxWidth: '100%',
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 14,
      backgroundColor: homeInk.chip,
    },
    chipGood: { backgroundColor: theme.colors.incomeTint },
    chipWarn: { backgroundColor: theme.colors.goldTint },
    chipText: { fontFamily: theme.font.bodyMedium, fontSize: 12, color: theme.colors.textSecondary },
    chipGoodText: { color: theme.colors.incomeText },
    chipWarnText: { color: theme.colors.warnInk },
  })
);
