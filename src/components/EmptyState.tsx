import { View, StyleSheet, useWindowDimensions } from 'react-native';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { useSheetSurface } from './SheetSurface';
import { themedStyles } from '@/theme/themedStyles';
import { EmptyScene, type Scene } from './EmptyScene';
import { SCREEN } from './screenStyles';

interface Props {
  scene?: Scene;
  title: string;
  subtitle?: string;
  /** See EmptyScene. */
  lightHeight?: number;
  /** What to do about it — a button (or a small form) that does the thing, not directions to it. */
  children?: React.ReactNode;
}

export function EmptyState({ scene, title, subtitle, lightHeight, children }: Props) {
  const inSheet = useSheetSurface();
  const { width } = useWindowDimensions();
  return (
    <View style={styles.wrap}>
      <EmptyScene scene={scene} light={!inSheet} lightHeight={lightHeight} />
      <Text accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      {subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
      {children && (
        <View style={[styles.action, { maxWidth: Math.min(ACTION_MAX, width - 2 * SCREEN.gutter) }]}>
          {children}
        </View>
      )}
    </View>
  );
}

/** The widest its button gets, on a tablet; on a phone it runs from gutter to gutter like any page's main button. */
const ACTION_MAX = 420;

const styles = themedStyles(() =>
  StyleSheet.create({
    // No padding at the sides: some pages put it inside their gutter and some do not, and its button is as wide in both.
    wrap: { alignItems: 'center', paddingTop: 28, paddingBottom: 16 },
    title: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 17,
      color: theme.colors.textPrimary,
      marginTop: 14,
      marginHorizontal: 24,
      textAlign: 'center',
      maxWidth: 360,
      lineHeight: 24,
    },
    subtitle: {
      fontFamily: theme.font.body,
      fontSize: 13,
      color: theme.colors.textSecondary,
      marginTop: 4,
      marginHorizontal: 24,
      textAlign: 'center',
      lineHeight: 20,
      maxWidth: 360,
    },
    action: { alignSelf: 'center', width: '100%', marginTop: 18 },
  })
);
