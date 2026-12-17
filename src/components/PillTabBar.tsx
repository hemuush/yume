import { useKeyboardOpen } from '@/components/useKeyboardOpen';
import { useEffect, useLayoutEffect, useState } from 'react';
import {
  View,
  I18nManager,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  Animated as RNAnimated,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { DURATIONS } from '@/lib/motionTimings';
import { CONTENT_ENTER, timing } from '@/lib/animation';
import { LinearGradient } from 'expo-linear-gradient';
import { hexToRgba } from '@/lib/color';
import type { Tabs } from 'expo-router';
import { Text } from '@/components/Text';
import { HomeIcon, ActivityIcon, YouIcon } from '@/components/icons/TabIcons';
import { theme } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { useTabDockMetrics } from '@/lib/uiScale';
import { usePressScale } from '@/hooks/usePressScale';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useAccent } from '@/theme/AccentContext';
import { selectedFill } from '@/theme/interactionColors';
import { themedStyles } from '@/theme/themedStyles';
import { useSchemeVersion } from '@/theme/SchemeBoundary';

type TabBarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>>[0];

const ICONS: Record<string, typeof HomeIcon> = {
  index: HomeIcon,
  transactions: ActivityIcon,
  you: YouIcon,
};

/** Screens that sit under a tab without being one: Plan and Reports are reached from You, so You stays lit on them. */
const PARENT_TAB: Record<string, string> = { plan: 'you' };

const PILL_TIMING = timing(DURATIONS.tabSwitch);
/** The pill's width on a standard phone, as on the board. */
const PILL_WIDTH = 272;
const ICON_SIZE = 21;

function Tab({
  label,
  Icon,
  focused,
  selection,
  index,
  height,
  showLabel,
  onPress,
  onLongPress,
}: {
  label: string;
  Icon: typeof HomeIcon;
  focused: boolean;
  selection: SharedValue<number>;
  index: number;
  height: number;
  showLabel: boolean;
  onPress: () => void;
  onLongPress: () => void;
}) {
  const { animatedStyle, onPressIn, onPressOut } = usePressScale(0.985);
  const reduce = useReduceMotion();
  const lift = useDerivedValue(() => {
    const target = selection.get() === index ? 1 : 0;
    return reduce ? target : withTiming(target, PILL_TIMING);
  });
  // Shift by half the group's width minus half the icon. This centers an inactive icon
  // without measuring the label or changing the layout between taps.
  const direction = I18nManager.isRTL ? -1 : 1;
  const groupStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: `${direction * 50 * (1 - lift.get())}%` as const }],
  }));
  const iconStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: -direction * ICON_SIZE * 0.5 * (1 - lift.get()) },
      { scale: 1 + 0.04 * lift.get() },
    ],
  }));
  const labelStyle = useAnimatedStyle(() => ({
    opacity: Math.max(0, (lift.get() - 0.55) / 0.45),
    transform: [{ translateX: `${-direction * 50 * (1 - lift.get())}%` as const }],
  }));
  return (
    <Pressable
      style={styles.tabSlot}
      onPress={onPress}
      onLongPress={onLongPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={label}
    >
      <RNAnimated.View style={animatedStyle}>
        <View style={[styles.tab, { height }]}>
          <Animated.View style={[styles.group, groupStyle]}>
            <Animated.View style={iconStyle}>
              <Icon
                color={focused ? theme.colors.link : theme.colors.inkSoft}
                size={ICON_SIZE}
                active={focused}
              />
            </Animated.View>
            {showLabel && (
              <Animated.View
                accessible={false}
                importantForAccessibility="no-hide-descendants"
                accessibilityElementsHidden
                style={[styles.labelSlot, labelStyle]}
              >
                <Text style={styles.label} numberOfLines={1} adjustsFontSizeToFit>
                  {label}
                </Text>
              </Animated.View>
            )}
          </Animated.View>
        </View>
      </RNAnimated.View>
    </Pressable>
  );
}

/**
 * The floating tab bar: a compact centred pill holding the three tabs (Home, Activity, You; fixed positions). Only the
 * chosen tab shows its name, on the soft indigo fill. Adding an
 * entry is done from Home's Expense, Income and Transfer buttons. It steps aside while the keyboard is up.
 */
export function PillTabBar({ state, descriptors, emitter, navigateToTab, insets }: TabBarProps) {
  useSchemeVersion();
  const { accent } = useAccent();
  const { stacked: stackedLabel, height, bottomGap, side, clearance } = useTabDockMetrics();
  const inner = stackedLabel ? theme.accessibility.minTouchTarget : Math.max(44, height - 12);
  const active = state.routes[state.index];
  const activeLabel = active ? (descriptors[active.key].options.title ?? active.name) : '';
  const shownLabel = PARENT_TAB[active?.name ?? ''] ? 'You' : activeLabel;
  const visible = state.routes.filter((route) => ICONS[route.name]);
  const activeTab = active ? (PARENT_TAB[active.name] ?? active.name) : '';
  const chosen = visible.findIndex((route) => route.name === activeTab);
  const { width: windowWidth } = useWindowDimensions();
  const reduce = useReduceMotion();
  // One UI-thread target drives the highlight, labels and icons. An accepted tap
  // starts them together before navigation has to lay out the destination.
  const selection = useSharedValue(chosen);
  useLayoutEffect(() => {
    selection.set(chosen);
  }, [chosen, selection]);
  const position = useDerivedValue(() => {
    const target = selection.get();
    return reduce ? target : withTiming(target, PILL_TIMING);
  });
  const direction = I18nManager.isRTL ? -1 : 1;
  const indicatorStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: `${direction * position.get() * 100}%` as const }],
  }));
  const keyboard = useKeyboardOpen();
  const [hasOpened, setHasOpened] = useState(false);
  useEffect(() => {
    if (keyboard) setHasOpened(true);
  }, [keyboard]);
  if (keyboard) return null;

  return (
    <Animated.View
      entering={hasOpened && !reduce ? CONTENT_ENTER : undefined}
      pointerEvents="box-none"
      style={[styles.dock, { bottom: insets.bottom + bottomGap, left: side, right: side }]}
    >
      <LinearGradient
        pointerEvents="none"
        colors={[hexToRgba(theme.colors.background, 0), hexToRgba(theme.colors.background, 0.94)]}
        locations={[0, 0.65]}
        style={[
          styles.fade,
          {
            height: clearance + insets.bottom + 28,
            bottom: -insets.bottom - bottomGap,
            left: -side,
            right: -side,
          },
        ]}
      />
      <View
        style={[
          styles.pill,
          { minHeight: height, borderRadius: height / 2 },
          // Compact and centred, as on the board; at large text it spans the width and names the tab beneath.
          stackedLabel ? styles.pillStacked : { width: Math.min(PILL_WIDTH, windowWidth - 2 * side) },
        ]}
        accessibilityRole="tablist"
      >
        <View style={styles.tabs}>
          {chosen >= 0 && (
            <Animated.View
              pointerEvents="none"
              testID={`tab-fill-${shownLabel}`}
              style={[
                styles.indicator,
                {
                  height: inner,
                  width: `${100 / visible.length}%`,
                  borderRadius: inner / 2,
                  backgroundColor: selectedFill(accent),
                  borderColor: hexToRgba(theme.colors.link, 0.22),
                },
                indicatorStyle,
              ]}
            />
          )}
          {visible.map((route, index) => {
            const focused = chosen === index;
            const label = descriptors[route.key].options.title ?? route.name;
            return (
              <Tab
                key={route.key}
                label={label}
                Icon={ICONS[route.name]}
                focused={focused}
                selection={selection}
                index={index}
                height={inner}
                showLabel={!stackedLabel}
                onPress={() => {
                  const event = emitter.emit({
                    type: 'tabPress',
                    target: route.key,
                    canPreventDefault: true,
                  });
                  if (!focused && !event.defaultPrevented) {
                    selection.set(index);
                    haptics.tap();
                    navigateToTab(route.key);
                  }
                }}
                onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })}
              />
            );
          })}
        </View>
        {stackedLabel && (
          <Text style={styles.activeLabel} accessible={false}>
            {shownLabel}
          </Text>
        )}
      </View>
    </Animated.View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    dock: {
      position: 'absolute',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
    },
    fade: { position: 'absolute' },
    pill: {
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 6,
      backgroundColor: theme.colors.surface,
      borderWidth: 1,
      borderColor: theme.colors.borderSoft,
      boxShadow: '0px 1px 2px rgba(22,27,51,0.04), 0px 10px 28px rgba(22,27,51,0.10)',
    },
    tabs: { width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    pillStacked: { flex: 1, paddingVertical: theme.space.sm, gap: theme.space.xs },
    activeLabel: {
      fontFamily: theme.font.bodyBold,
      fontSize: 13,
      lineHeight: 16,
      color: theme.colors.ink,
      textAlign: 'center',
    },
    indicator: { position: 'absolute', start: 0, borderWidth: StyleSheet.hairlineWidth },
    tabSlot: { flex: 1, minWidth: theme.accessibility.minTouchTarget },
    tab: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
      paddingHorizontal: 3,
    },
    group: { flexDirection: 'row', alignItems: 'center', flexShrink: 1, gap: 4 },
    labelSlot: { flexShrink: 1 },
    label: { fontFamily: theme.font.bodyBold, fontSize: 13.5, color: theme.colors.link, lineHeight: 18 },
  })
);
