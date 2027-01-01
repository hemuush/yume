import { View, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { ToggleSwitch } from '@/components/ToggleSwitch';
import { tile } from '@/components/screenStyles';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';

/**
 * A yes/no choice as one row, in a form or a list of settings: what it is, a line saying what it does where that is not
 * plain, the switch on the right. It stands on a tile of its own, or (`grouped`) on the one it shares with the rows round
 * it, a fine rule above every one but the first.
 */
export function SwitchRow({
  title,
  hint,
  value,
  onChange,
  disabled,
  grouped = false,
  divider = false,
  accessibilityLabel = title,
}: {
  title: string;
  hint?: string;
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
  grouped?: boolean;
  divider?: boolean;
  /** What the switch is called aloud, where the title is a whole sentence. */
  accessibilityLabel?: string;
}) {
  return (
    <View style={[styles.row, !grouped && styles.own, divider && styles.divider]}>
      <View style={styles.copy}>
        <Text style={styles.title}>{title}</Text>
        {!!hint && <Text style={styles.hint}>{hint}</Text>}
      </View>
      <ToggleSwitch
        value={value}
        onChange={onChange}
        accessibilityLabel={accessibilityLabel}
        disabled={disabled}
      />
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      columnGap: 12,
      minHeight: 52,
      paddingVertical: theme.space.row,
    },
    own: { ...tile(), paddingVertical: theme.space.row, marginBottom: 12 },
    divider: { borderTopWidth: 1, borderTopColor: theme.colors.borderSoft },
    copy: { flex: 1, minWidth: 0 },
    title: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 15,
      lineHeight: 20,
      color: theme.colors.textPrimary,
    },
    hint: { fontFamily: theme.font.body, fontSize: 12, lineHeight: 17, color: theme.colors.textMuted },
  })
);
