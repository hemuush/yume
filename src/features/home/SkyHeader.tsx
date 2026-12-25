import { useLayoutEffect, useState } from 'react';
import { View, Pressable, StyleSheet, LayoutChangeEvent } from 'react-native';
import ReanimatedAnimated, {
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  useDerivedValue,
  runOnJS,
  interpolate,
  Extrapolation,
} from 'react-native-reanimated';
import { router } from 'expo-router';
import Feather from '@expo/vector-icons/Feather';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text, MAX_FONT_SCALE } from '@/components/Text';
import { MainTabTitle } from '@/components/MainTabTitle';
import { HEADER } from '@/components/headerMetrics';
import { HeaderUserButton } from '@/components/AppHeader';
import { theme } from '@/constants/theme';
import { withPressed } from '@/lib/pressed';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useStacked } from '@/hooks/useStacked';
import type { CollapsingHeader } from '@/hooks/useCollapsingHeader';
import { SkyBackdrop } from './SkyBackdrop';
import { GLASS } from '@/components/Glass';
import { wallpaperTop } from './HomeWallpaper';
import { headerIsCollapsed } from './headerMotion';
import { themedStyles } from '@/theme/themedStyles';

/** The title row's height; the band keeps just this row (plus BAR_PAD) once collapsed. */
const ROW = HEADER.actionSize;
const BAR_PAD = HEADER.collapsedGap;
/** Match the compact Plan and Activity headers and the pushed form headers. */
const TITLE_SIZE = { root: 22, pushed: 20 } as const;
/** Where the title ends up when the header collapses, whatever size it started at. */
const COLLAPSED_TITLE_SIZE = 18;

/** Shared title/actions header. Optional collapse pins the title and reveals the summary/accessory. */
export function SkyHeader({
  title,
  subtitle,
  actions,
  children,
  showBack,
  onBack,
  hideUser,
  collapse,
  listInset,
  summary,
  collapsedAccessory,
  wallpaper = false,
  backdropColor,
  mainTab = false,
  onTabTitlePress,
  closeIcon = false,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children?: React.ReactNode;
  showBack?: boolean;
  /** What Back does first, instead of leaving the screen. */
  onBack?: () => void;
  hideUser?: boolean;
  collapse?: CollapsingHeader;
  /** Cancel the list's matching top inset in native layout, leaving the real header height in flow. */
  listInset?: number;
  /** A short line with the screen's key figure, shown beside the title once collapsed. */
  summary?: React.ReactNode;
  /** A control shown in the title row once collapsed (it stands in for `children`). */
  collapsedAccessory?: React.ReactNode;
  /** The screen has Home's wallpaper behind it: no wash, and the collapsed bar takes the wallpaper's top. */
  wallpaper?: boolean;
  backdropColor?: string;
  mainTab?: boolean;
  onTabTitlePress?: (animated: boolean) => void;
  /** The back button as a × in a frosted disc: a screen you close rather than step back from (Add). */
  closeIcon?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();
  const reflowTitle = useStacked();
  const top = insets.top + HEADER.topGap;
  const titleSize = showBack ? TITLE_SIZE.pushed : TITLE_SIZE.root;
  const titleScale = COLLAPSED_TITLE_SIZE / titleSize;

  // Measured, not hardcoded, so a larger system font still collapses to exactly the title row.
  const fallbackY = useSharedValue(0);
  const fallbackD = useSharedValue(0);
  const scrollY = collapse?.scrollY ?? fallbackY;
  const distance = collapse?.distance ?? fallbackD;
  const titleWidth = useSharedValue(0);
  // Stop invalidating every header style once scrolling passes the collapse range.
  const shift = useDerivedValue(() => Math.min(Math.max(0, distance.value), Math.max(0, scrollY.value)));
  const hasExpanded = Boolean(subtitle || children);
  const hasCompact = summary != null || collapsedAccessory != null;
  // A single row only sheds 2 dp of padding. Keep the backdrop pinned to that
  // distance, but give the title and summary a full row of scroll to transition.
  const collapseProgress = useDerivedValue(() => {
    if (distance.value <= 0) return 0;
    if (hasExpanded) return shift.value / distance.value;
    return Math.min(1, Math.max(0, scrollY.value) / Math.max(ROW, distance.value));
  });
  const [rootHeight, setRootHeight] = useState(0);
  const [rowHeight, setRowHeight] = useState<number>(ROW);
  const onMeasure = collapse?.onMeasure;
  useLayoutEffect(() => {
    if (rootHeight > 0) onMeasure?.(rootHeight, Math.max(0, rootHeight - (top + rowHeight + BAR_PAD)));
  }, [rootHeight, rowHeight, top, onMeasure]);
  const onRootLayout = (e: LayoutChangeEvent) => {
    const h = e.nativeEvent.layout.height;
    if (h > 0) setRootHeight(h);
  };

  // Touch/focus follows visibility: the compact chip must not activate while still transparent.
  const [collapsed, setCollapsed] = useState(false);
  const [expandedInteractive, setExpandedInteractive] = useState(true);
  const compactActive = useSharedValue(false);
  useAnimatedReaction(
    () => collapseProgress.value,
    (now, prev) => {
      const compact = hasCompact && headerIsCollapsed(now, compactActive.value);
      if (compact !== compactActive.value) {
        compactActive.value = compact;
        runOnJS(setCollapsed)(compact);
      }
      if (hasExpanded && now < 0.5 !== (prev == null || prev < 0.5))
        runOnJS(setExpandedInteractive)(now < 0.5);
    }
  );

  const progress = () => {
    'worklet';
    return collapseProgress.value;
  };
  const rootStyle = useAnimatedStyle(() => {
    return { transform: [{ translateY: -shift.value }] };
  });
  const rowStyle = useAnimatedStyle(() => {
    return { transform: [{ translateY: shift.value }] };
  });
  const titleStyle = useAnimatedStyle(() => {
    const s = reduce ? 1 : interpolate(progress(), [0, 1], [1, titleScale]);
    return { transform: [{ scale: s }] };
  });
  const fadeStyle = useAnimatedStyle(() => {
    const p = progress();
    // The second term undoes the clip's own shift, so the content still leaves with the header.
    const lift = reduce ? 0 : p * 8;
    return { opacity: 1 - Math.min(1, p * 1.8), transform: [{ translateY: -shift.value - lift }] };
  });
  // Written in as the line leaves, just after the title has stepped down.
  const summaryStyle = useAnimatedStyle(() => {
    const p = progress();
    const t = interpolate(p, [0.55, 0.95], [0, 1], Extrapolation.CLAMP);
    const shrink = reduce ? 0 : titleWidth.value * (1 - titleScale);
    return { opacity: t, transform: [{ translateX: -shrink + (reduce ? 0 : (1 - t) * 6) }] };
  });
  const accessoryStyle = useAnimatedStyle(() => {
    const t = interpolate(progress(), [0.5, 0.9], [0, 1], Extrapolation.CLAMP);
    return { opacity: t, transform: [{ translateY: reduce ? 0 : (1 - t) * 8 }] };
  });

  return (
    <ReanimatedAnimated.View
      style={[
        collapse && (listInset === undefined ? styles.over : { zIndex: 10, marginBottom: -listInset }),
        rootStyle,
      ]}
      onLayout={collapse ? onRootLayout : undefined}
    >
      {(collapse || !wallpaper) && (
        <SkyBackdrop
          scrollY={scrollY}
          distance={distance}
          collapsedHeight={top + rowHeight + BAR_PAD}
          barColor={backdropColor ?? wallpaperTop()}
          fadeEdge={!backdropColor}
        />
      )}
      <View style={[styles.band, { paddingTop: top }]}>
        <ReanimatedAnimated.View
          style={[styles.titleRow, rowStyle]}
          onLayout={(e) => {
            const { height } = e.nativeEvent.layout;
            if (height > 0) setRowHeight(height);
          }}
        >
          {showBack && (
            <Pressable
              onPress={onBack ?? (() => router.back())}
              hitSlop={12}
              style={withPressed(styles.backBtn)}
              accessibilityRole="button"
              accessibilityLabel={closeIcon ? 'Close' : 'Back'}
            >
              <Feather
                name={closeIcon ? 'x' : 'chevron-left'}
                size={closeIcon ? 19 : 22}
                color={theme.colors.ink}
              />
            </Pressable>
          )}
          <View style={mainTab ? styles.mainTitleBlock : styles.titleBlock}>
            {mainTab ? (
              <MainTabTitle
                title={title}
                onPress={onTabTitlePress ? () => onTabTitlePress(!reduce) : undefined}
              />
            ) : (
              <ReanimatedAnimated.Text
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[
                  styles.title,
                  { fontSize: titleSize, lineHeight: Math.round(titleSize * 1.2) },
                  titleStyle,
                ]}
                accessibilityRole="header"
                numberOfLines={reflowTitle ? 2 : 1}
                onLayout={(e) => {
                  const { width } = e.nativeEvent.layout;
                  if (width > 0) titleWidth.value = width;
                }}
              >
                {title}
              </ReanimatedAnimated.Text>
            )}
            {summary != null && collapse && (
              <ReanimatedAnimated.View
                style={[styles.summary, summaryStyle]}
                pointerEvents="none"
                accessibilityElementsHidden={!collapsed}
                importantForAccessibility={collapsed ? 'auto' : 'no-hide-descendants'}
              >
                {summary}
              </ReanimatedAnimated.View>
            )}
          </View>
          {collapsedAccessory != null && collapse && (
            <ReanimatedAnimated.View
              style={[mainTab && styles.tabAccessory, accessoryStyle]}
              pointerEvents={collapsed ? 'auto' : 'none'}
              accessibilityElementsHidden={!collapsed}
              importantForAccessibility={collapsed ? 'auto' : 'no-hide-descendants'}
            >
              {collapsedAccessory}
            </ReanimatedAnimated.View>
          )}
          {(actions != null || !hideUser) && (
            <View style={styles.actions}>
              {actions}
              {!hideUser && <HeaderUserButton />}
            </View>
          )}
        </ReanimatedAnimated.View>
        {(subtitle || children) && (
          // Stays under the title row and cuts off there, so nothing scrolling away is drawn through the title.
          <ReanimatedAnimated.View style={[styles.belowClip, rowStyle]} pointerEvents="box-none">
            <ReanimatedAnimated.View
              style={[styles.below, fadeStyle]}
              pointerEvents={expandedInteractive ? 'auto' : 'none'}
              accessibilityElementsHidden={!expandedInteractive}
              importantForAccessibility={expandedInteractive ? 'auto' : 'no-hide-descendants'}
            >
              {subtitle ? (
                <Text style={styles.subtitle} numberOfLines={1}>
                  {subtitle}
                </Text>
              ) : null}
              {children}
            </ReanimatedAnimated.View>
          </ReanimatedAnimated.View>
        )}
      </View>
    </ReanimatedAnimated.View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    over: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 10 },
    band: { paddingHorizontal: HEADER.gutter, paddingBottom: HEADER.bottomGap },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      minHeight: ROW,
      zIndex: 1,
    },
    mainTitleBlock: { flexGrow: 1, flexShrink: 1, flexDirection: 'row', alignItems: 'center' },
    titleBlock: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center' },
    tabAccessory: { flexShrink: 1, minWidth: HEADER.actionSize },
    actions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    title: {
      fontFamily: theme.font.roundedBold,
      color: theme.colors.ink,
      transformOrigin: 'left center',
      // Never squeezed by what sits beside it: even a fraction of a point less than its text needs cuts the last
      // letters to an ellipsis. Only a title longer than the whole row is cut (maxWidth).
      flexShrink: 0,
      maxWidth: '100%',
    },
    // The title is the one that must stay whole: when the row is short, the summary (invisible until the header
    // collapses) gives way, so "Savings goals" never reads "Savings …" because of a figure nobody can see yet.
    summary: { marginLeft: 10, flexShrink: 1, minWidth: 0 },
    // As wide as the screen and a little taller than its content, so a sideways drag and soft shadows are not cut.
    belowClip: {
      overflow: 'hidden',
      marginHorizontal: -HEADER.gutter,
      paddingHorizontal: HEADER.gutter,
      paddingBottom: 6,
      marginBottom: -6,
    },
    below: { gap: 6, paddingTop: 6, paddingBottom: 2 },
    backBtn: {
      width: HEADER.actionSize,
      height: HEADER.actionSize,
      borderRadius: HEADER.actionSize / 2,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: GLASS.fillStrong,
      borderWidth: 1,
      borderColor: GLASS.edge,
    },
    subtitle: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 13,
      color: theme.colors.textSecondary,
    },
  })
);

/**
 * The line a collapsed SkyHeader shows beside its title: a dot in the screen's colour, the figure in bold
 * mono, then a few words ("₹23,249 due in 14 days"). With no figure, just the words ("Backed up today").
 */
export function HeaderSummary({ figure, rest, dot }: { figure?: string; rest: string; dot: string }) {
  return (
    <View style={summaryStyles.row}>
      <View style={[summaryStyles.dot, { backgroundColor: dot }]} />
      <Text style={summaryStyles.text} numberOfLines={1}>
        {figure ? <Text style={summaryStyles.figure}>{figure} </Text> : null}
        {rest}
      </Text>
    </View>
  );
}

const summaryStyles = themedStyles(() =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0 },
    dot: { width: 6, height: 6, borderRadius: 3 },
    text: {
      flexShrink: 1,
      fontFamily: theme.font.bodyMedium,
      fontSize: 12,
      color: theme.colors.textSecondary,
    },
    figure: { fontFamily: theme.font.monoBold, fontSize: 12, color: theme.colors.textPrimary },
  })
);
