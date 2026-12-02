import { View, Pressable, StyleSheet, LayoutChangeEvent } from 'react-native';
import ReanimatedAnimated, { useAnimatedStyle, SharedValue } from 'react-native-reanimated';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { theme } from '@/constants/theme';
import { YumeLogo } from '@/components/YumeLogo';
import { HEADER } from '@/components/headerMetrics';
import { HeaderIconButton, HeaderUserButton } from '@/components/AppHeader';
import { PeriodCursor } from '@/lib/period';
import { MonthPill } from './MonthPill';
import { WrapButton } from './WrapButton';
import type { ReadyWrap } from '@/features/wrap/wrapWindow';
import { withPressed } from '@/lib/pressed';
import { themedStyles } from '@/theme/themedStyles';

/** How far Home scrolls before the header's bottom edge appears. */
const EDGE_AFTER = 12;

/**
 * Home's header, one row pinned over the page (content is padded by `onHeight`): Yume's mark (tap to scroll to the
 * top), the period it is showing (tap to pick another), then a ready Wrap, the bell with what needs you and the
 * profile. A hairline appears under it once the page scrolls beneath.
 */
export function HomeHeader({
  cursor,
  onChange,
  alertCount,
  scrollY,
  onHeight,
  wraps = [],
  onPlayWrap,
  onBrandPress,
}: {
  cursor: PeriodCursor;
  onChange: (next: PeriodCursor) => void;
  /** How many things need you — the bell shows it as a count. */
  alertCount: number;
  /** The Home ScrollView's vertical offset — draws the edge. */
  scrollY: SharedValue<number>;
  /** The header's height, for the ScrollView's top padding. */
  onHeight: (height: number) => void;
  /** The Wraps ready today (wrapWindow.ts); the Wrap button shows only while there's one. */
  wraps?: ReadyWrap[];
  onPlayWrap?: (wrap: ReadyWrap) => void;
  /** Tapping the Yume mark (Home scrolls back to the top). Without it the mark is only a picture. */
  onBrandPress?: () => void;
}) {
  const insets = useSafeAreaInsets();
  const edgeStyle = useAnimatedStyle(() => ({ opacity: scrollY.value > EDGE_AFTER ? 1 : 0 }));

  return (
    <View
      style={[styles.root, { paddingTop: insets.top + HEADER.topGap }]}
      onLayout={(e: LayoutChangeEvent) => onHeight(e.nativeEvent.layout.height)}
    >
      <View style={styles.row}>
        {onBrandPress ? (
          <Pressable
            onPress={onBrandPress}
            hitSlop={8}
            style={withPressed(styles.brand)}
            accessibilityRole="button"
            accessibilityLabel="Yume, scroll to top"
          >
            <YumeLogo size={28} />
          </Pressable>
        ) : (
          <View style={styles.brand}>
            <YumeLogo size={28} />
          </View>
        )}
        <View style={styles.period}>
          <MonthPill cursor={cursor} onChange={onChange} />
        </View>
        <View style={styles.actions}>
          {onPlayWrap && <WrapButton wraps={wraps} onPlay={onPlayWrap} />}
          <HeaderIconButton
            icon="bell"
            onPress={() => router.push('/notifications')}
            label={alertCount > 0 ? `Alerts, ${alertCount}` : 'Alerts'}
            count={alertCount}
            size={HEADER.actionSize}
          />
          <HeaderUserButton size={40} />
        </View>
      </View>
      <ReanimatedAnimated.View style={[styles.edge, edgeStyle]} pointerEvents="none" />
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    root: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      zIndex: 10,
      backgroundColor: theme.colors.home.background,
      paddingHorizontal: HEADER.gutter,
      paddingBottom: HEADER.bottomGap,
    },
    row: { minHeight: HEADER.actionSize, flexDirection: 'row', alignItems: 'center', gap: 8 },
    brand: { minHeight: 44, minWidth: 36, justifyContent: 'center' },
    period: { flex: 1, minWidth: 0, alignItems: 'flex-start' },
    actions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    edge: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      height: StyleSheet.hairlineWidth,
      backgroundColor: theme.colors.home.edge,
    },
  })
);
