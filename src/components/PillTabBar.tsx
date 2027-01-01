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
import Feather from '@expo/vector-icons/Feather';
import { LinearGradient } from 'expo-linear-gradient';
import { hexToRgba } from '@/lib/color';
import type { Tabs } from 'expo-router';
import { ScaleButton } from '@/components/ScaleButton';
import { Text } from '@/components/Text';
import { HomeIcon, ActivityIcon, YouIcon } from '@/components/icons/TabIcons';
import { theme } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { openAddOfType } from '@/lib/openAdd';
import { useTabDockMetrics } from '@/lib/uiScale';
import { usePressScale } from '@/hooks/usePressScale';
import { useReduceMotion } from '@/hooks/useReduceMotion';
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

/** The tabs that carry the Add button beside the pill. Home has its own "Add expense". */
const ADD_BESIDE = new Set(['transactions', 'you']);

const PILL_TIMING = timing(DURATIONS.tabSwitch);
/** The pill's width on a standard phone, as drawn. */
const PILL_WIDTH = 270;
const ICON_SIZE = 20;
const ADD_SIZE = 56;
const ADD_GAP = 16;

function Tab({
  label,
  Icon,
  focused,
  selection,
  index,
  height,
  onPress,
  onLongPress,
}: {
  label: string;
  Icon: typeof HomeIcon;
  focused: boolean;
  selection: SharedValue<number>;
  index: number;
  height: number;
  onPress: () => void;
  onLongPress: () => void;
}) {
  const { animatedStyle, onPressIn, onPressOut } = usePressScale(0.985);
  const reduce = useReduceMotion();
  const chosen = useDerivedValue(() => {
    const target = selection.get() === index ? 1 : 0;
    return reduce ? target : withTiming(target, PILL_TIMING);
  });
  // The ink version lies over the quiet one and fades in with the tap, so the weight never jumps the layout.
  const onStyle = useAnimatedStyle(() => ({ opacity: chosen.get() }));
  const offStyle = useAnimatedStyle(() => ({ opacity: 1 - chosen.get() }));
  const face = (on: boolean) => (
    <>
      <Icon color={on ? theme.colors.ink : theme.colors.inkSoft} size={ICON_SIZE} active={on} />
      <Text
        style={[styles.label, on && styles.labelOn]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.6}
      >
        {label}
      </Text>
    </>
  );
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
        <View style={[styles.tab, { minHeight: height }]}>
          <Animated.View style={[styles.face, offStyle]}>{face(false)}</Animated.View>
          <Animated.View
            testID={`tab-on-${label}`}
            importantForAccessibility="no-hide-descendants"
            accessibilityElementsHidden
            style={[styles.face, styles.faceOn, onStyle]}
          >
            {face(true)}
          </Animated.View>
        </View>
      </RNAnimated.View>
    </Pressable>
  );
}

/**
 * The floating tab bar: a centred pill holding the three tabs (Home, Activity, You; fixed positions), each an icon over
 * its name. A pale sky pill glides to the chosen one, whose name and icon are in ink. On Activity and You a round Add
 * button stands beside the pill; Home has its own Add expense. It steps aside while the keyboard is up.
 */
export function PillTabBar({ state, descriptors, emitter, navigateToTab, insets }: TabBarProps) {
  useSchemeVersion();
  const { stacked: stackedLabel, height, bottomGap, side, clearance } = useTabDockMetrics();
  const inner = Math.max(theme.accessibility.minTouchTarget, height - 4);
  const active = state.routes[state.index];
  const activeLabel = active ? (descriptors[active.key].options.title ?? active.name) : '';
  const shownLabel = PARENT_TAB[active?.name ?? ''] ? 'You' : activeLabel;
  const visible = state.routes.filter((route) => ICONS[route.name]);
  const activeTab = active ? (PARENT_TAB[active.name] ?? active.name) : '';
  const chosen = visible.findIndex((route) => route.name === activeTab);
  const showAdd = ADD_BESIDE.has(activeTab);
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
          // Compact and centred, as drawn; at large text it takes all the width there is.
          stackedLabel
            ? styles.pillStacked
            : {
                width: Math.min(PILL_WIDTH, windowWidth - 2 * side - (showAdd ? ADD_SIZE + ADD_GAP : 0)),
              },
        ]}
        accessibilityRole="tablist"
      >
        <View style={styles.tabs}>
          {chosen >= 0 && (
            <Animated.View
              pointerEvents="none"
              testID={`tab-fill-${shownLabel}`}
              style={[styles.indicator, { width: `${100 / visible.length}%` }, indicatorStyle]}
            >
              <View style={[styles.indicatorFill, { borderRadius: inner / 2 }]} />
            </Animated.View>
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
      </View>
      {showAdd && (
        <Animated.View entering={reduce ? undefined : CONTENT_ENTER}>
          <ScaleButton
            onPress={() => {
              haptics.tap();
              void openAddOfType('expense');
            }}
            style={styles.add}
            accessibilityRole="button"
            accessibilityLabel="Add expense"
          >
            <Feather name="plus" size={24} color={theme.colors.onCoral} />
          </ScaleButton>
        </Animated.View>
      )}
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
      gap: ADD_GAP,
    },
    fade: { position: 'absolute' },
    pill: {
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 6,
      backgroundColor: theme.colors.surface,
      // It floats over the page, so it alone casts a shade; on the dark page, where a shade does not show, an edge.
      borderWidth: 1,
      borderColor: theme.colors.floatEdge,
      boxShadow: theme.colors.floatShade,
    },
    tabs: { width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    pillStacked: { flex: 1 },
    // One tab wide, so moving it by its own width lands on the next.
    indicator: { position: 'absolute', start: 0, top: 0, bottom: 0 },
    indicatorFill: { flex: 1, marginVertical: 3.5, backgroundColor: theme.colors.home.selected },
    tabSlot: { flex: 1, minWidth: theme.accessibility.minTouchTarget },
    tab: { justifyContent: 'center' },
    face: { alignItems: 'center', justifyContent: 'center', gap: 2, paddingHorizontal: 2 },
    faceOn: { ...StyleSheet.absoluteFill },
    label: {
      fontFamily: theme.font.body,
      fontSize: 11,
      lineHeight: 14,
      textAlign: 'center',
      color: theme.colors.inkSoft,
    },
    labelOn: { fontFamily: theme.font.bodyMedium, color: theme.colors.ink },
    add: {
      width: ADD_SIZE,
      height: ADD_SIZE,
      borderRadius: ADD_SIZE / 2,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.coral,
    },
  })
);
