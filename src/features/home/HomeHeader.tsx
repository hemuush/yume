import { useId } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import Animated, { useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/components/Text';
import { pushOnce } from '@/lib/pushOnce';
import { theme } from '@/constants/theme';
import { MainTabTitle } from '@/components/MainTabTitle';
import { HEADER } from '@/components/headerMetrics';
import { HeaderIconButton } from '@/components/AppHeader';
import { ScaleButton } from '@/components/ScaleButton';
import { YumeLogo } from '@/components/YumeLogo';
import { haptics } from '@/lib/haptics';
import { withPressed } from '@/lib/pressed';
import { PeriodCursor } from '@/lib/period';
import { MonthPill } from './MonthPill';
import { themedStyles } from '@/theme/themedStyles';

/** How far the page colour under the header fades out below it. */
const FADE = 12;

/** The figure the header keeps once the page has scrolled past the large one. */
export interface FoldedHeadline {
  /** "Left after bills", with the month's name when it is not this one. */
  label: string;
  amount: string;
}

/** 0 at `from` and before, 1 at `to` and after. */
function ramp(value: number, from: number, to: number): number {
  'worklet';
  return Math.max(0, Math.min(1, (value - from) / (to - from || 1)));
}

/** What is out of sight takes no touch and is not read out. */
const shown = (visible: boolean) =>
  ({
    pointerEvents: visible ? 'box-none' : 'none',
    accessibilityElementsHidden: !visible,
    importantForAccessibility: visible ? 'auto' : 'no-hide-descendants',
  }) as const;

/**
 * Home's header, pinned over the page: the Yume mark, the period pill, the bell, and your initial, which opens You and
 * Settings. As the large figure scrolls up under it, the header folds: it takes the page's colour, the name gives way
 * to that figure and the period pill to a + for a new expense. Home is the app's one screen, so this is also the way
 * to You and Settings.
 */
export function HomeHeader({
  cursor,
  onChange,
  userName,
  alertCount,
  onBrandPress,
  scrollY,
  fold = 0,
  folded = false,
  headline = null,
  onAdd,
  onHeight,
}: {
  cursor: PeriodCursor;
  onChange: (next: PeriodCursor) => void;
  userName: string | null;
  /** How many things need you — the bell shows it as a count. */
  alertCount: number;
  /** Tapping the Yume logo, or the folded figure (Home scrolls back to the top). Without it the logo is only a picture. */
  onBrandPress?: () => void;
  /** How far the page has scrolled. */
  scrollY?: SharedValue<number>;
  /** The scroll over which the header folds: where the large figure has gone under it. */
  fold?: number;
  /** The folded figure and + are the ones on show, so they are the ones that take touches. */
  folded?: boolean;
  /** Null when there is no figure to keep (nothing added yet): the header then never folds. */
  headline?: FoldedHeadline | null;
  /** Adds an expense, from the + on the folded header. */
  onAdd?: () => void;
  /** The header's height, for the page to leave room for it. */
  onHeight?: (height: number) => void;
}) {
  const insets = useSafeAreaInsets();
  const still = useSharedValue(0);
  const y = scrollY ?? still;
  const folds = headline != null && fold > 0;
  const initial = userName?.trim().charAt(0).toUpperCase();
  const fadeId = `fade${useId().replace(/[^a-zA-Z0-9]/g, '')}`;

  // The page's colour comes in as soon as something passes under the header.
  const groundStyle = useAnimatedStyle(() => ({ opacity: ramp(y.value, 0, fold > 0 ? fold * 0.35 : 32) }));
  const openStyle = useAnimatedStyle(() => ({
    opacity: folds ? 1 - ramp(y.value, fold * 0.2, fold * 0.55) : 1,
  }));
  const foldedStyle = useAnimatedStyle(() => {
    const p = folds ? ramp(y.value, fold * 0.55, fold) : 0;
    return { opacity: p, transform: [{ translateY: (1 - p) * 8 }] };
  });
  const onLayout = (e: LayoutChangeEvent) => onHeight?.(e.nativeEvent.layout.height);
  const isFolded = folds && folded;

  return (
    <View style={styles.wrap} pointerEvents="box-none" onLayout={onLayout}>
      {/* Once the page’s controls have gone under it, a touch here must not reach them. */}
      <Animated.View style={[styles.ground, groundStyle]} pointerEvents={folded ? 'auto' : 'none'} />
      <Animated.View style={[styles.fade, groundStyle]} pointerEvents="none">
        <Svg width="100%" height={FADE}>
          <Defs>
            <LinearGradient id={fadeId} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={theme.colors.home.background} stopOpacity={1} />
              <Stop offset="1" stopColor={theme.colors.home.background} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height={FADE} fill={`url(#${fadeId})`} />
        </Svg>
      </Animated.View>
      <View style={[styles.band, { paddingTop: insets.top + HEADER.topGap }]} pointerEvents="box-none">
        <View style={styles.lead} pointerEvents="box-none">
          <Animated.View style={openStyle} {...shown(!isFolded)}>
            <MainTabTitle title="Yume" onPress={onBrandPress} />
          </Animated.View>
          {folds && (
            <Animated.View style={[styles.foldedTitle, foldedStyle]} {...shown(isFolded)}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${headline.label}, ${headline.amount}. Back to top`}
                onPress={onBrandPress}
                style={withPressed(styles.figure)}
              >
                <YumeLogo size={20} />
                <View style={styles.figureCopy}>
                  <Text style={styles.figureLabel} numberOfLines={1} maxFontSizeMultiplier={1.3}>
                    {headline.label}
                  </Text>
                  <Text
                    style={styles.figureAmount}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.6}
                    maxFontSizeMultiplier={1.3}
                  >
                    {headline.amount}
                  </Text>
                </View>
              </Pressable>
            </Animated.View>
          )}
        </View>
        <View style={styles.actions} pointerEvents="box-none">
          <View style={styles.pillSlot} pointerEvents="box-none">
            <Animated.View style={openStyle} {...shown(!isFolded)}>
              <MonthPill cursor={cursor} onChange={onChange} />
            </Animated.View>
            {folds && (
              <Animated.View style={[styles.plusSlot, foldedStyle]} {...shown(isFolded)}>
                <ScaleButton
                  accessibilityRole="button"
                  accessibilityLabel="Add expense"
                  onPress={() => {
                    haptics.tap();
                    onAdd?.();
                  }}
                  style={styles.plus}
                >
                  <Feather name="plus" size={20} color={theme.colors.onCoral} />
                </ScaleButton>
              </Animated.View>
            )}
          </View>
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
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    wrap: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 2 },
    ground: { ...StyleSheet.absoluteFill, backgroundColor: theme.colors.home.background },
    fade: { position: 'absolute', left: 0, right: 0, top: '100%', height: FADE },
    band: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      paddingHorizontal: HEADER.gutter,
      paddingBottom: HEADER.bottomGap,
    },
    lead: { flex: 1, minWidth: 0 },
    // Over the name, on the same mark.
    foldedTitle: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, justifyContent: 'center' },
    figure: { flexDirection: 'row', alignItems: 'center', columnGap: 10, minHeight: HEADER.actionSize },
    figureCopy: { flexShrink: 1, minWidth: 0 },
    figureLabel: {
      fontFamily: theme.font.body,
      fontSize: 11,
      lineHeight: 14,
      color: theme.colors.textSecondary,
    },
    figureAmount: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 19,
      lineHeight: 24,
      fontVariant: ['tabular-nums'],
      color: theme.colors.textPrimary,
    },
    actions: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
    // Room for the +, which takes the pill's place.
    pillSlot: { minWidth: HEADER.actionSize, flexShrink: 1, alignItems: 'flex-end' },
    plusSlot: { position: 'absolute', right: 0, top: 0, bottom: 0, justifyContent: 'center' },
    plus: {
      width: HEADER.actionSize,
      height: HEADER.actionSize,
      borderRadius: theme.radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.coral,
    },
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
