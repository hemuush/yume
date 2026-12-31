import { View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { ScaleButton } from '@/components/ScaleButton';
import { Text } from '@/components/Text';
import { screenStyles as h } from '@/components/screenStyles';
import { theme } from '@/constants/theme';
import { homeInk } from '@/theme/ink';
import { styles } from './backup.styles';

/** One of the two file actions, a row of its own at the foot of the page. */
export function FileRow({
  icon,
  label,
  sub,
  onPress,
  dimmed,
  divider,
}: {
  icon: 'share' | 'folder';
  label: string;
  sub: string;
  onPress?: () => void;
  dimmed?: boolean;
  divider?: boolean;
}) {
  return (
    <ScaleButton
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={sub}
      accessibilityState={{ disabled: !onPress }}
      style={[styles.fileRow, dimmed && styles.tileDimmed]}
    >
      {divider && <View style={h.rowRule} />}
      <View style={styles.fileIcon}>
        <Feather name={icon} size={17} color={homeInk.link} />
      </View>
      <View style={styles.fileCopy}>
        <Text style={styles.fileLabel}>{label}</Text>
        <Text style={styles.fileSub}>{sub}</Text>
      </View>
      <Feather name="chevron-right" size={18} color={theme.colors.textMuted} />
    </ScaleButton>
  );
}
