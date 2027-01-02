import { View, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/components/Text';
import { pushOnce } from '@/lib/pushOnce';
import { theme } from '@/constants/theme';
import { MainTabTitle } from '@/components/MainTabTitle';
import { HEADER } from '@/components/headerMetrics';
import { HeaderIconButton } from '@/components/AppHeader';
import { ScaleButton } from '@/components/ScaleButton';
import { haptics } from '@/lib/haptics';
import { PeriodCursor } from '@/lib/period';
import { MonthPill } from './MonthPill';
import { themedStyles } from '@/theme/themedStyles';

/**
 * Home's header, fixed above the page: the Yume mark, the period pill, the bell, and your initial, which opens You and
 * Settings. Home is the app's one screen, so this is also the way to those two.
 */
export function HomeHeader({
  cursor,
  onChange,
  userName,
  alertCount,
  onBrandPress,
}: {
  cursor: PeriodCursor;
  onChange: (next: PeriodCursor) => void;
  userName: string | null;
  /** How many things need you — the bell shows it as a count. */
  alertCount: number;
  /** Tapping the Yume logo (Home scrolls back to the top). Without it the logo is only a picture. */
  onBrandPress?: () => void;
}) {
  const insets = useSafeAreaInsets();
  const initial = userName?.trim().charAt(0).toUpperCase();
  return (
    <View style={[styles.band, { paddingTop: insets.top + HEADER.topGap }]}>
      <MainTabTitle title="Yume" onPress={onBrandPress} />
      <View style={styles.actions}>
        <MonthPill cursor={cursor} onChange={onChange} />
        <HeaderIconButton
          icon="bell"
          onPress={() => pushOnce('/notifications')}
          label={alertCount > 0 ? `Alerts, ${alertCount}` : 'Alerts'}
          count={alertCount}
          size={HEADER.actionSize}
        />
        <ScaleButton
          accessibilityRole="button"
          accessibilityLabel="You and Settings"
          onPress={() => {
            haptics.tap();
            pushOnce('/profile');
          }}
          style={styles.avatar}
        >
          {initial ? (
            <Text style={styles.initial} maxFontSizeMultiplier={1.3}>
              {initial}
            </Text>
          ) : (
            <Feather name="user" size={18} color={theme.colors.onPicked} />
          )}
        </ScaleButton>
      </View>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    band: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      paddingHorizontal: HEADER.gutter,
      paddingBottom: HEADER.bottomGap,
    },
    actions: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
    avatar: {
      width: HEADER.actionSize,
      height: HEADER.actionSize,
      borderRadius: theme.radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.picked,
    },
    initial: { fontFamily: theme.font.bodyBold, fontSize: 15, color: theme.colors.onPicked },
  })
);
