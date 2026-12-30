import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { pushOnce } from '@/lib/pushOnce';
import { LinearGradient } from 'expo-linear-gradient';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Text } from '@/components/Text';
import { SCREEN } from '@/components/screenStyles';
import { theme } from '@/constants/theme';
import { withPressed } from '@/lib/pressed';
import { themedStyles } from '@/theme/themedStyles';
import { useStacked } from '@/hooks/useStacked';

/**
 * The card Settings opens with, on the logo’s sky: how well the data is backed up and one button to back up. It says
 * "safe" only with a copy outside this phone too: a backup in the phone's own folder is lost with the phone. The shield
 * turns amber and the button coral when a backup is due, failed or missing.
 */
export const SettingsSafety = memo(function SettingsSafety({
  backupLoaded,
  attention,
  failed,
  offPhone,
  sub,
}: {
  backupLoaded: boolean;
  /** A backup is stale, failed or missing. */
  attention: boolean;
  failed: boolean;
  /** A recent copy is kept outside this phone. */
  offPhone: boolean;
  sub: string;
}) {
  const stacked = useStacked('early');
  const due = backupLoaded && (attention || failed);
  const title = !backupLoaded
    ? 'Backup'
    : failed
      ? 'Backup failed'
      : due
        ? 'Back up soon'
        : offPhone
          ? 'Your data is safe'
          : 'Backed up on this phone';
  return (
    <LinearGradient colors={[theme.colors.home.selected, theme.colors.primaryTint]} style={styles.card}>
      <View style={[styles.top, stacked && styles.topStacked]}>
        <View style={styles.disc}>
          <MaterialCommunityIcons
            name={
              !backupLoaded || (!due && !offPhone)
                ? 'shield-outline'
                : due
                  ? 'shield-alert-outline'
                  : 'shield-check-outline'
            }
            size={22}
            color={
              !backupLoaded || (!due && !offPhone)
                ? theme.colors.link
                : due
                  ? theme.colors.warnInk
                  : theme.colors.incomeText
            }
          />
        </View>
        <View style={styles.copy}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.sub}>{sub}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={due ? 'Back up now' : 'Back up'}
          onPress={() => pushOnce('/backup')}
          hitSlop={4}
          style={withPressed([styles.button, stacked && styles.buttonStacked, due && styles.buttonDue])}
        >
          <Text style={[styles.buttonText, due && styles.buttonDueText]}>
            {due ? 'Back up now' : 'Back up'}
          </Text>
        </Pressable>
      </View>
    </LinearGradient>
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    card: {
      marginHorizontal: SCREEN.gutter,
      marginTop: 8,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: theme.radius.xl,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      ...theme.shadow.card,
    },
    top: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    topStacked: { flexWrap: 'wrap' },
    buttonStacked: { width: '100%' },
    disc: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.home.surface,
    },
    copy: { flexGrow: 1, flexShrink: 1, flexBasis: 140, minWidth: 0 },
    title: { fontFamily: theme.font.bodyBold, fontSize: 15, lineHeight: 21, color: theme.colors.textPrimary },
    sub: { fontFamily: theme.font.body, fontSize: 12, lineHeight: 17, color: theme.colors.textSecondary },
    button: {
      minHeight: 36,
      paddingHorizontal: 12,
      borderRadius: theme.radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.action,
    },
    buttonDue: { backgroundColor: theme.colors.coral },
    buttonText: { fontFamily: theme.font.bodyBold, fontSize: 13, color: theme.colors.onInk },
    buttonDueText: { color: theme.colors.onFlat },
  })
);
