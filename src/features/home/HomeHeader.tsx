import { useEffect, useState } from 'react';
import { View, Pressable, StyleSheet, LayoutChangeEvent } from 'react-native';
import { Text } from '@/components/Text';
import ReanimatedAnimated, {
  useSharedValue,
  useDerivedValue,
  useAnimatedStyle,
  useAnimatedReaction,
  runOnJS,
  SharedValue,
} from 'react-native-reanimated';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { theme } from '@/constants/theme';
import { SkyBackdrop } from './SkyBackdrop';
import { YumeLogo } from '@/components/YumeLogo';
import { HEADER } from '@/components/headerMetrics';
import { HeaderIconButton } from '@/components/AppHeader';
import { PeriodCursor } from '@/lib/period';
import { MonthPill } from './MonthPill';
import { WrapButton } from './WrapButton';
import type { ReadyWrap } from '@/features/wrap/wrapWindow';
import { headerIsCollapsed } from './headerMotion';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useStacked } from '@/hooks/useStacked';
import { withPressed } from '@/lib/pressed';
import { themedStyles } from '@/theme/themedStyles';
import { toLocalIsoDate } from '@/lib/date';
import { weekdayDayMonth } from '@/lib/dateLabels';

function greetingWord(): string {
  const h = new Date().getHours();
  if (h < 12) return 'morning';
  if (h < 17) return 'afternoon';
  return 'evening';
}

// The collapsed band keeps just the brand row plus this much padding under it.
const COLLAPSED_BOTTOM_PAD = 10;
const MONTH_PICKER_HANDOFF = 96;

/**
 * Home header over the ScrollView (absolute; content padded by `onHeight`): the page colour with a faint theme
 * wash (SkyBackdrop). Scroll collapse = transforms only: band slides up, brand row counter-slides, compact month
 * pill fades in, and a solid bar takes over behind the brand row.
 */
export function HomeHeader({
  cursor,
  onChange,
  userName,
  alertCount,
  scrollY,
  onHeight,
  wraps = [],
  onPlayWrap,
  onBrowseWrap,
  onBrandPress,
  today = toLocalIsoDate(new Date()),
}: {
  cursor: PeriodCursor;
  onChange: (next: PeriodCursor) => void;
  userName: string | null;
  /** How many things need you — the bell shows it as a count. */
  alertCount: number;
  /** The Home ScrollView's vertical offset — drives the collapse. */
  scrollY: SharedValue<number>;
  /** The header's full (expanded) height, for the ScrollView's top padding. */
  onHeight: (height: number) => void;
  /** The recaps currently announced on Home. */
  wraps?: ReadyWrap[];
  onPlayWrap?: (wrap: ReadyWrap) => void;
  onBrowseWrap?: () => void;
  /** Tapping the Yume logo (Home scrolls back to the top). Without it the logo is only a picture. */
  onBrandPress?: () => void;
  today?: string;
}) {
  const reduce = useReduceMotion();
  const stacked = useStacked();
  const insets = useSafeAreaInsets();
  // The same top spacing as every other screen's SkyHeader.
  const contentTop = insets.top + HEADER.topGap;

  // How far the band can travel: its full height minus the brand row and a little padding. Measured, not
  // hardcoded, so a larger system font still collapses to exactly the brand row.
  const [bandHeight, setBandHeight] = useState(0);
  const [rowBottom, setRowBottom] = useState(0);
  const distance = useSharedValue(0);
  useEffect(() => {
    distance.value =
      bandHeight > 0 && rowBottom > 0 ? Math.max(0, bandHeight - rowBottom - COLLAPSED_BOTTOM_PAD) : 0;
  }, [bandHeight, rowBottom, distance]);

  const [showCompactMonth, setShowCompactMonth] = useState(false);
  const [hideGreeting, setHideGreeting] = useState(false);
  const compactMonthVisible = useSharedValue(false);
  const shift = useDerivedValue(() => Math.min(Math.max(0, distance.value), Math.max(0, scrollY.value)));
  const progress = useDerivedValue(() => (distance.value > 0 ? shift.value / distance.value : 0));
  const miniProgress = useDerivedValue(() => {
    const start = Math.max(distance.value, MONTH_PICKER_HANDOFF);
    return Math.min(1, Math.max(0, (scrollY.value - start) / 24));
  });
  useAnimatedReaction(
    () => {
      return headerIsCollapsed(miniProgress.value, compactMonthVisible.value);
    },
    (now, prev) => {
      if (now !== prev) {
        compactMonthVisible.value = now;
        runOnJS(setShowCompactMonth)(now);
      }
    }
  );

  useAnimatedReaction(
    () => progress.value >= 0.625,
    (hidden, previous) => {
      if (hidden !== previous) runOnJS(setHideGreeting)(hidden);
    }
  );

  const bandStyle = useAnimatedStyle(() => {
    return { transform: [{ translateY: -shift.value }] };
  });
  const rowStyle = useAnimatedStyle(() => {
    return { transform: [{ translateY: shift.value }] };
  });
  const fadeStyle = useAnimatedStyle(() => {
    const p = progress.value;
    return { opacity: 1 - Math.min(1, p * 1.6), transform: [{ translateY: reduce ? 0 : -p * 8 }] };
  });
  const miniStyle = useAnimatedStyle(() => {
    const t = miniProgress.value;
    return { opacity: t, transform: [{ scale: reduce ? 1 : 0.92 + 0.08 * t }] };
  });

  return (
    <ReanimatedAnimated.View
      style={[styles.root, bandStyle]}
      onLayout={(e: LayoutChangeEvent) => onHeight(e.nativeEvent.layout.height)}
    >
      <SkyBackdrop
        scrollY={scrollY}
        distance={distance}
        collapsedHeight={bandHeight > 0 && rowBottom > 0 ? rowBottom + COLLAPSED_BOTTOM_PAD : 0}
        barColor={theme.colors.home.background}
        fadeEdge={false}
      />
      <View
        style={[styles.band, { paddingTop: contentTop }]}
        onLayout={(e) => setBandHeight(e.nativeEvent.layout.height)}
      >
        <ReanimatedAnimated.View
          style={[styles.row, rowStyle]}
          onLayout={(e: LayoutChangeEvent) => {
            const { y, height } = e.nativeEvent.layout;
            setRowBottom(y + height);
          }}
        >
          {onBrandPress ? (
            <Pressable
              onPress={onBrandPress}
              hitSlop={8}
              style={withPressed(styles.brandRow)}
              accessibilityRole="button"
              accessibilityLabel="Yume, scroll to top"
            >
              <YumeLogo size={26} />
              <Text style={styles.brand}>Yume</Text>
            </Pressable>
          ) : (
            <View style={styles.brandRow}>
              <YumeLogo size={26} />
              <Text style={styles.brand}>Yume</Text>
            </View>
          )}
          <ReanimatedAnimated.View
            style={[styles.miniSlot, miniStyle]}
            pointerEvents={showCompactMonth ? 'auto' : 'none'}
            accessibilityElementsHidden={!showCompactMonth}
            importantForAccessibility={showCompactMonth ? 'auto' : 'no-hide-descendants'}
          >
            <MonthPill cursor={cursor} onChange={onChange} compact />
          </ReanimatedAnimated.View>
          <View style={styles.actions}>
            <HeaderIconButton
              icon="bell"
              onPress={() => router.push('/notifications')}
              label={alertCount > 0 ? `Alerts, ${alertCount}` : 'Alerts'}
              count={alertCount}
              size={HEADER.actionSize}
              glass
            />
            {onPlayWrap && <WrapButton wraps={wraps} onPlay={onPlayWrap} onBrowse={onBrowseWrap} />}
          </View>
        </ReanimatedAnimated.View>

        {/* The greeting scrolls away under the brand row. */}
        <ReanimatedAnimated.View
          style={[styles.fading, fadeStyle]}
          pointerEvents={hideGreeting ? 'none' : 'auto'}
          accessibilityElementsHidden={hideGreeting}
          importantForAccessibility={hideGreeting ? 'no-hide-descendants' : 'auto'}
        >
          <View style={[styles.greetRow, stacked && styles.greetStacked]}>
            <Text style={styles.greet}>
              Good {greetingWord()}
              {userName ? (
                <>
                  , <Text style={styles.greetName}>{userName}</Text>
                </>
              ) : null}
              .
            </Text>
            <Text style={styles.date}>{weekdayDayMonth(today)}</Text>
          </View>
        </ReanimatedAnimated.View>
      </View>
    </ReanimatedAnimated.View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    root: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 10 },
    fading: { paddingTop: 2 },
    miniSlot: { flex: 1, minWidth: 0, alignItems: 'flex-end' },
    band: { paddingHorizontal: HEADER.gutter, paddingBottom: 10, gap: 4, overflow: 'hidden' },
    row: {
      minHeight: HEADER.actionSize,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
    },
    brandRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    brand: { fontFamily: theme.font.roundedBold, fontSize: 22, letterSpacing: 0.2, color: theme.colors.ink },
    actions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    greetRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 },
    greetStacked: { flexDirection: 'column', alignItems: 'flex-start', gap: 4 },
    date: {
      flexShrink: 0,
      fontFamily: theme.font.body,
      fontSize: 13,
      lineHeight: 17,
      color: theme.colors.home.secondaryText,
    },
    greet: {
      flexShrink: 1,
      fontFamily: theme.font.bodyMedium,
      fontSize: 19,
      lineHeight: 24,
      color: theme.colors.ink,
    },
    greetName: { fontFamily: theme.font.bodyBold },
  })
);
