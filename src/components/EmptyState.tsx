import { View, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { SuuIllustration } from './SuuIllustration';
import { themedStyles } from '@/theme/themedStyles';
import { EmptyScene, type Scene } from './EmptyScene';

interface Props {
  scene?: Scene;
  illustration?: React.ReactNode;
  title: string;
  subtitle?: string;
  /** What to do about it — a button (or a small form) that does the thing, not directions to it. */
  children?: React.ReactNode;
}

export function EmptyState({
  scene,
  illustration = scene ? (
    <EmptyScene scene={scene} />
  ) : (
    <SuuIllustration size={56} pose="sleepy" animate={false} />
  ),
  title,
  subtitle,
  children,
}: Props) {
  return (
    <View style={styles.wrap}>
      {illustration}
      <Text accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      {subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
      {children && <View style={styles.action}>{children}</View>}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    wrap: { alignItems: 'center', paddingVertical: 16, paddingHorizontal: 20 },
    title: {
      fontFamily: theme.font.bodyBold,
      fontSize: 17,
      color: theme.colors.textPrimary,
      marginTop: 8,
      textAlign: 'center',
      maxWidth: 360,
      lineHeight: 24,
    },
    subtitle: {
      fontFamily: theme.font.body,
      fontSize: 13,
      color: theme.colors.textSecondary,
      marginTop: 4,
      textAlign: 'center',
      lineHeight: 20,
      maxWidth: 360,
    },
    action: { alignSelf: 'center', width: '100%', maxWidth: 320, marginTop: 14 },
  })
);
