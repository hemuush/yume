import { useEffect, useLayoutEffect, useState } from 'react';
import { AppState, View, StyleSheet, LayoutChangeEvent } from 'react-native';
import { Text } from '@/components/Text';
import ReanimatedAnimated, {
  useSharedValue,
  useDerivedValue,
  useAnimatedStyle,
  useAnimatedReaction,
  runOnJS,
  SharedValue,
} from 'react-native-reanimated';
import { pushOnce } from '@/lib/pushOnce';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { theme } from '@/constants/theme';
import { SkyBackdrop } from '@/components/SkyBackdrop';
import { MainTabTitle } from '@/components/MainTabTitle';
import { HEADER } from '@/components/headerMetrics';
import { HeaderIconButton } from '@/components/AppHeader';
import { PeriodCursor } from '@/lib/period';
import { MonthPill } from './MonthPill';
import { headerIsCollapsed } from '@/components/headerMotion';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { themedStyles } from '@/theme/themedStyles';

function greetingWord(): string {
  const h = new Date().getHours();
  if (h < 12) return 'morning';
  if (h < 17) return 'afternoon';
  return 'evening';
}

/** Until the greeting next changes: noon, 5 pm or midnight. */
function msToNextGreeting(now = new Date()): number {
  const h = now.getHours();
  const next = h < 12 ? 12 : h < 17 ? 17 : 24;
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), next).getTime() - now.getTime() + 50;
}

/** The header is memoised and Home stays open for hours, so the word is refreshed on a timer and on resume. */
function useGreetingWord(): string {
  const [word, setWord] = useState(greetingWord);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(timer);
      setWord(greetingWord());
      timer = setTimeout(refresh, msToNextGreeting());
    };
    refresh();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, []);
  return word;
}

// The collapsed band keeps just the brand row plus this much padding under it.
const COLLAPSED_BOTTOM_PAD = HEADER.collapsedGap;
const MONTH_PICKER_HANDOFF = 96;

/**
 * Home header over the ScrollView (negative margin balances the list inset): the page colour with a faint theme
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
  listInset = 0,
  onBrandPress,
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
  listInset?: number;
  /** Tapping the Yume logo (Home scrolls back to the top). Without it the logo is only a picture. */
  onBrandPress?: () => void;
}) {
  const reduce = useReduceMotion();
  const greeting = useGreetingWord();
  const insets = useSafeAreaInsets();
  // The same top spacing as every other screen's SkyHeader.
  const contentTop = insets.top + HEADER.topGap;

  // How far the band can travel: its full height minus the brand row and a little padding. Measured, not
  // hardcoded, so a larger system font still collapses to exactly the brand row.
  const [bandHeight, setBandHeight] = useState(0);
  const [rowBottom, setRowBottom] = useState(0);
  const distance = useSharedValue(0);
  useLayoutEffect(() => {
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
      style={[styles.root, { marginBottom: -listInset }, bandStyle]}
      onLayout={(e: LayoutChangeEvent) => {
        // Hidden tabs can report zero while the scene is still mounted.
        const { height } = e.nativeEvent.layout;
        if (height > 0) onHeight(height);
      }}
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
        onLayout={(e) => {
          const { height } = e.nativeEvent.layout;
          if (height > 0) setBandHeight(height);
        }}
      >
        <ReanimatedAnimated.View
          style={[styles.row, rowStyle]}
          onLayout={(e: LayoutChangeEvent) => {
            const { y, height } = e.nativeEvent.layout;
            if (height > 0) setRowBottom(y + height);
          }}
        >
          <MainTabTitle title="Yume" onPress={onBrandPress} />
          <ReanimatedAnimated.View
            style={[styles.miniSlot, miniStyle]}
            pointerEvents={showCompactMonth ? 'auto' : 'none'}
            accessibilityElementsHidden={!showCompactMonth}
            importantForAccessibility={showCompactMonth ? 'auto' : 'no-hide-descendants'}
          >
            <MonthPill cursor={cursor} onChange={onChange} compact />
          </ReanimatedAnimated.View>
          <HeaderIconButton
            icon="bell"
            onPress={() => pushOnce('/notifications')}
            label={alertCount > 0 ? `Alerts, ${alertCount}` : 'Alerts'}
            count={alertCount}
            size={HEADER.actionSize}
            glass
          />
        </ReanimatedAnimated.View>

        {/* The greeting scrolls away under the brand row. */}
        <ReanimatedAnimated.View
          style={[styles.fading, fadeStyle]}
          pointerEvents={hideGreeting ? 'none' : 'auto'}
          accessibilityElementsHidden={hideGreeting}
          importantForAccessibility={hideGreeting ? 'no-hide-descendants' : 'auto'}
        >
          <View style={styles.greetRow}>
            <Text style={styles.greet}>
              Good {greeting}
              {userName ? (
                <>
                  , <Text style={styles.greetName}>{userName}</Text>
                </>
              ) : null}
              .
            </Text>
          </View>
        </ReanimatedAnimated.View>
      </View>
    </ReanimatedAnimated.View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    root: { zIndex: 10 },
    fading: { paddingTop: 2 },
    miniSlot: { flex: 1, minWidth: 0, alignItems: 'flex-end' },
    band: { paddingHorizontal: HEADER.gutter, paddingBottom: HEADER.bottomGap, gap: 4, overflow: 'hidden' },
    row: {
      minHeight: HEADER.actionSize,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    greetRow: { flexDirection: 'row', alignItems: 'baseline' },
    greet: {
      flexShrink: 1,
      fontFamily: theme.font.roundedBold,
      fontSize: 24,
      lineHeight: 30,
      letterSpacing: -0.2,
      color: theme.colors.ink,
    },
    greetName: { fontFamily: theme.font.roundedBold },
  })
);
