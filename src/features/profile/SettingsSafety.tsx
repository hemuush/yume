import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { pushOnce } from '@/lib/pushOnce';
import { Text } from '@/components/Text';
import { SoftLight } from '@/components/SoftLight';
import { PrimaryButton } from '@/components/PrimaryButton';
import { FIGURE, FIGURE_LABEL, FIGURE_SUB } from '@/constants/textStyles';
import { SCREEN } from '@/components/screenStyles';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';

/**
 * What Settings opens with: how well the data is backed up, how long ago, and one button to back up. It says "safe"
 * only with a copy outside this phone too: a backup in the phone's own folder is lost with the phone. The label turns
 * amber and the button coral when a backup is due, failed or missing.
 */
export const SettingsSafety = memo(function SettingsSafety({
  backupLoaded,
  attention,
  failed,
  offPhone,
  sub,
  when = null,
}: {
  backupLoaded: boolean;
  /** A backup is stale, failed or missing. */
  attention: boolean;
  failed: boolean;
  /** A recent copy is kept outside this phone. */
  offPhone: boolean;
  sub: string;
  /** The last backup's day in words ("3 days ago"): the block's large figure. Null when there is none to name. */
  when?: string | null;
}) {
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
    <View style={styles.block}>
      <View>
        <SoftLight />
        {when ? (
          <>
            <Text style={[styles.label, due && styles.labelDue]}>{title}</Text>
            <Text style={styles.figure} numberOfLines={1} adjustsFontSizeToFit>
              {when.charAt(0).toUpperCase() + when.slice(1)}
            </Text>
          </>
        ) : (
          <Text style={[styles.title, due && styles.labelDue]}>{title}</Text>
        )}
        <Text style={styles.sub}>{sub}</Text>
      </View>
      <PrimaryButton
        title={due ? 'Back up now' : 'Back up'}
        accessibilityLabel={due ? 'Back up now' : 'Back up'}
        variant={due ? 'primary' : 'secondary'}
        onPress={() => pushOnce('/backup')}
        style={styles.button}
      />
    </View>
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    block: { marginHorizontal: SCREEN.gutter, marginTop: theme.space.xl },
    label: FIGURE_LABEL,
    labelDue: { color: theme.colors.warnInk },
    figure: { ...FIGURE, marginTop: 4 },
    title: {
      fontFamily: theme.font.body,
      fontSize: 28,
      lineHeight: 36,
      letterSpacing: -0.6,
      textAlign: 'center',
      marginBottom: 4,
      color: theme.colors.textPrimary,
    },
    sub: FIGURE_SUB,
    button: { marginTop: 16 },
  })
);
