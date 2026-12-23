import { useState } from 'react';
import { Animated as CoreAnimated, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Feather from '@expo/vector-icons/Feather';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Text } from '@/components/Text';
import { usePressScale } from '@/hooks/usePressScale';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useStacked } from '@/hooks/useStacked';
import { timing } from '@/lib/animation';
import { haptics } from '@/lib/haptics';
import { openAddOfType } from '@/lib/openAdd';
import { theme } from '@/constants/theme';
import { SCREEN } from '@/components/screenStyles';
import { themedValue } from '@/theme/themedStyles';
import { homeTones } from './homeTones';

type ActionType = 'expense' | 'income' | 'transfer';
const ACTIONS: { type: ActionType; label: string; icon: React.ComponentProps<typeof Feather>['name'] }[] = [
  { type: 'expense', label: 'Add expense', icon: 'plus' },
  { type: 'income', label: 'Income', icon: 'arrow-down-left' },
  { type: 'transfer', label: 'Transfer', icon: 'repeat' },
];
/** Below this width the plus and its circle are smaller, so the words keep to one line. */
const NARROW = 390;
const HEIGHT = 46;
const GAP = 8;
/** The main action is half as wide again as the other two. */
const MAIN_SHARE = 1.5;
/** The ripple under a finger, and the plus turning. */
const RIPPLE_MS = 520;

/** The middle of the Add expense button, in the row's own coordinates: where an added expense sets off from. */
export function addButtonCentre(contentWidth: number, stacked: boolean) {
  const inner = contentWidth - 2 * SCREEN.gutter;
  const width = stacked ? inner : ((inner - 2 * GAP) * MAIN_SHARE) / (MAIN_SHARE + 2);
  return { x: SCREEN.gutter + width / 2, y: HEIGHT / 2 };
}

function useActionLayout() {
  const stacked = useStacked();
  const { width, fontScale } = useWindowDimensions();
  // Preserve the label when the two narrower buttons have no room for a glyph.
  const secondaryWidth = (width - 2 * SCREEN.gutter - 2 * GAP) / (MAIN_SHARE + 2);
  return {
    stacked,
    tight: width < NARROW,
    showIcons: stacked || secondaryWidth >= 34 + 55 * Math.max(1, fontScale),
  };
}

const AnimatedPressable = CoreAnimated.createAnimatedComponent(Pressable);

function Action({
  type,
  label,
  icon,
  stacked,
  tight,
  showIcons,
}: (typeof ACTIONS)[number] & ReturnType<typeof useActionLayout>) {
  const main = type === 'expense';
  const reduce = useReduceMotion();
  const { animatedStyle, onPressIn, onPressOut } = usePressScale(0.95);
  const wave = useSharedValue(0);
  const [origin, setOrigin] = useState(0);
  const [width, setWidth] = useState(0);
  const turn = useSharedValue(0);
  const ink = main ? theme.colors.onCoral : type === 'income' ? theme.colors.incomeText : theme.colors.link;
  const ripple = useAnimatedStyle(() => ({
    opacity: wave.value <= 0 || wave.value >= 1 ? 0 : (1 - wave.value) * (main ? 0.4 : 0.22),
    transform: [{ scale: wave.value }],
  }));
  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value * 180}deg` }] }));
  const glyph = main ? (
    <View style={[styles.plus, tight && styles.plusTight]}>
      <Animated.View style={spin}>
        <Feather name={icon} size={tight ? 14 : 17} color={ink} />
      </Animated.View>
    </View>
  ) : (
    showIcons && <Feather name={icon} size={15} color={ink} />
  );
  return (
    <AnimatedPressable
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      onPressIn={(event) => {
        onPressIn();
        if (reduce) return;
        setOrigin(event.nativeEvent.locationX);
        wave.set(0);
        wave.set(withTiming(1, timing(RIPPLE_MS)));
      }}
      onPressOut={onPressOut}
      onPress={() => {
        haptics.tap();
        if (main && !reduce) {
          turn.set(0);
          turn.set(withTiming(1, timing(RIPPLE_MS)));
        }
        void openAddOfType(type);
      }}
      style={[
        styles.wrap,
        main && styles.main,
        !stacked && (main ? styles.mainWide : styles.equalWidth),
        animatedStyle,
      ]}
      accessibilityRole="button"
      accessibilityLabel={main ? 'Add expense' : `Add ${label.toLowerCase()}`}
    >
      <View style={styles.face} pointerEvents="none">
        <LinearGradient colors={homeTones[type]} style={StyleSheet.absoluteFill} />
        <Animated.View
          style={[
            styles.ripple,
            {
              width: width * 2.2,
              height: width * 2.2,
              borderRadius: width * 1.1,
              left: origin - width * 1.1,
              top: HEIGHT / 2 - width * 1.1,
              backgroundColor: main ? theme.colors.white : ink,
            },
            ripple,
          ]}
        />
      </View>
      <View style={styles.action} pointerEvents="none">
        {glyph}
        <Text style={[styles.label, main && styles.labelMain, { color: ink }]}>{label}</Text>
      </View>
    </AnimatedPressable>
  );
}

/** Quick entry shortcuts. Each opens Add with its entry type selected. */
export function HeroActions() {
  const layout = useActionLayout();
  return (
    <View style={[styles.row, layout.stacked && styles.stacked]}>
      {ACTIONS.map((a) => (
        <Action key={a.type} {...a} {...layout} />
      ))}
    </View>
  );
}

export function HeroActionsSkeleton() {
  const { stacked } = useActionLayout();
  return (
    <View
      style={[styles.row, stacked && styles.stacked]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {ACTIONS.map(({ type }) => (
        <View
          key={type}
          style={[
            styles.wrap,
            styles.placeholder,
            !stacked && (type === 'expense' ? styles.mainWide : styles.equalWidth),
          ]}
        />
      ))}
    </View>
  );
}

// Drawn at the design's own measures, not through the app's density scale.
const styles = themedValue(() =>
  StyleSheet.create({
    row: { marginHorizontal: SCREEN.gutter, flexDirection: 'row', gap: GAP },
    stacked: { flexDirection: 'column' },
    wrap: { minWidth: 0, minHeight: HEIGHT, borderRadius: 14, justifyContent: 'center' },
    // The shadow needs a fill of its own under the gradient.
    main: { backgroundColor: theme.colors.coral, ...theme.shadow.coral },
    mainWide: { flex: MAIN_SHARE },
    equalWidth: { flex: 1 },
    face: { ...StyleSheet.absoluteFill, borderRadius: 14, overflow: 'hidden' },
    ripple: { position: 'absolute' },
    placeholder: { height: HEIGHT, backgroundColor: theme.colors.home.control },
    action: {
      minHeight: HEIGHT,
      paddingHorizontal: 6,
      paddingVertical: 6,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
    },
    plus: {
      width: 25,
      height: 25,
      borderRadius: 12.5,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(255,255,255,0.34)',
    },
    plusTight: { width: 19, height: 19, borderRadius: 9.5 },
    label: { fontFamily: theme.font.bodyMedium, flexShrink: 1, textAlign: 'center', fontSize: 13 },
    labelMain: { fontFamily: theme.font.bodyBold, fontSize: 15 },
  })
);
