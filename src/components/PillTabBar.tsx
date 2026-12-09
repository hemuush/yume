import { useEffect, useState } from 'react';
import { View, Pressable, StyleSheet, Keyboard, I18nManager, Animated as RNAnimated } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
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

function Tab({
  label,
  Icon,
  focused,
  height,
  showLabel,
  onPress,
  onLongPress,
}: {
  label: string;
  Icon: typeof HomeIcon;
  focused: boolean;
  height: number;
  showLabel: boolean;
  onPress: () => void;
  onLongPress: () => void;
}) {
  const { animatedStyle, onPressIn, onPressOut } = usePressScale();
  const reduce = useReduceMotion();
  const lift = useSharedValue(focused ? 1 : 0);
  useEffect(() => {
    const target = focused ? 1 : 0;
    lift.set(reduce ? target : withTiming(target, PILL_TIMING));
  }, [focused, reduce, lift]);
  const iconStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -1 * lift.get() }, { scale: 1 + 0.08 * lift.get() }],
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
          <Animated.View style={iconStyle}>
            <Icon color={focused ? theme.colors.link : theme.colors.inkSoft} size={20} active={focused} />
          </Animated.View>
          {showLabel && (
            <Text style={[styles.label, focused && styles.labelSelected]} numberOfLines={1}>
              {label}
            </Text>
          )}
        </View>
      </RNAnimated.View>
    </Pressable>
  );
}

/**
 * The floating tab bar: a pill holding the three tabs (Home, Activity, You; fixed positions and a tinted active state). Adding an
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
  const reduce = useReduceMotion();
  // One pill under the tabs that glides to the chosen one (the slots are equal widths, so its place is index × slot).
  const visible = state.routes.filter((route) => ICONS[route.name]);
  const activeTab = active ? (PARENT_TAB[active.name] ?? active.name) : '';
  const chosen = visible.findIndex((route) => route.name === activeTab);
  const [rowWidth, setRowWidth] = useState(0);
  const slot = visible.length ? rowWidth / visible.length : 0;
  const indicatorWidth = Math.min(stackedLabel ? slot : 96, Math.max(0, slot - 6));
  // Animate in slots so a resize immediately uses the new width, even mid-transition.
  const pillIndex = useSharedValue(Math.max(0, chosen));
  useEffect(() => {
    if (chosen >= 0) pillIndex.set(reduce ? chosen : withTiming(chosen, PILL_TIMING));
  }, [chosen, reduce, pillIndex]);
  const slotOffset = I18nManager.isRTL ? -slot : slot;
  const pillStyle = useAnimatedStyle(() => ({ transform: [{ translateX: pillIndex.get() * slotOffset }] }));
  // Null is the initial mount. Only a dock returning after the keyboard plays an entrance.
  const [keyboard, setKeyboard] = useState<boolean | null>(null);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboard(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboard(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  if (keyboard) return null;

  return (
    <Animated.View
      entering={keyboard === false && !reduce ? CONTENT_ENTER : undefined}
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
          stackedLabel && styles.pillStacked,
        ]}
        accessibilityRole="tablist"
      >
        <View style={styles.tabs} onLayout={(e) => setRowWidth(e.nativeEvent.layout.width)}>
          {slot > 0 && chosen >= 0 && (
            <Animated.View
              pointerEvents="none"
              testID={`tab-fill-${activeLabel}`}
              style={[
                styles.indicator,
                {
                  start: (slot - indicatorWidth) / 2,
                  width: indicatorWidth,
                  height: inner,
                  borderRadius: inner / 2,
                  backgroundColor: selectedFill(accent),
                  borderColor: hexToRgba(theme.colors.link, 0.22),
                },
                pillStyle,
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
                height={inner}
                showLabel={!stackedLabel}
                onPress={() => {
                  const event = emitter.emit({
                    type: 'tabPress',
                    target: route.key,
                    canPreventDefault: true,
                  });
                  if (!focused && !event.defaultPrevented) {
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
    dock: { position: 'absolute', flexDirection: 'row', alignItems: 'center', gap: 8 },
    fade: { position: 'absolute' },
    pill: {
      flex: 1,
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
    pillStacked: { paddingVertical: theme.space.sm, gap: theme.space.xs },
    activeLabel: {
      fontFamily: theme.font.bodyBold,
      fontSize: 13,
      lineHeight: 16,
      color: theme.colors.ink,
      textAlign: 'center',
    },
    indicator: { position: 'absolute', top: 0, borderWidth: StyleSheet.hairlineWidth },
    tabSlot: { flex: 1, minWidth: theme.accessibility.minTouchTarget },
    tab: { alignItems: 'center', justifyContent: 'center', gap: 2 },
    label: { fontFamily: theme.font.bodyMedium, fontSize: 12, color: theme.colors.inkSoft, lineHeight: 16 },
    labelSelected: { fontFamily: theme.font.bodyBold, color: theme.colors.link },
  })
);
