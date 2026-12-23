import { View, Pressable, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import { useDrawnValue } from '@/hooks/useDrawnValue';
import { themedValue } from '@/theme/themedStyles';
import { openingPart, OPENING_MS, pop, useOpening } from './homeOpening';
import { homeTones } from './homeTones';
import { RunningAmount } from './RunningAmount';

export type LegendKey = 'spent' | 'saved' | 'due';

export interface LegendItem {
  key: LegendKey;
  label: string;
  minor: number;
  /** "66%", "<1%": its share of what the month had to spend. */
  share?: string;
  /** The same share as a number, 0 to 1, for its bar; left out, there is no bar. */
  fraction?: number;
  onPress?: () => void;
  expanded?: boolean;
  /** What tapping it does, read after its name. */
  hint?: string;
  /** The selected row also supplies the headline figure. */
  selected?: boolean;
}

/**
 * Where the figures stand: `beside` the ring on one card, in a `row` of columns under it, or as full-width `lines` on
 * a narrow phone or at large text.
 */
export type LegendLayout = 'beside' | 'row' | 'lines';

/** How long a bar takes to its new share, with the ring. */
const GLIDE_MS = 560;

/** What went out, what was put aside and what is still to pay, each with its sign and its share as a bar. */
export function HeroLegend({
  items,
  layout,
  width,
  flash,
}: {
  items: LegendItem[];
  layout: LegendLayout;
  /** The card's width beside the ring. */
  width?: number;
  /** Lights the Spent row for a moment after an entry is added. */
  flash?: SharedValue<number>;
}) {
  const clock = useOpening();
  const beside = layout === 'beside';
  const arrive = useAnimatedStyle(() => {
    const t = openingPart(clock.value, 160, 420);
    return { opacity: t, transform: [{ translateX: beside ? (1 - t) * 22 : 0 }] };
  });
  return (
    <Animated.View
      needsOffscreenAlphaCompositing
      style={[
        legendStyles.card,
        { flexDirection: layout === 'row' ? 'row' : 'column' },
        beside ? { width } : legendStyles.under,
        arrive,
      ]}
    >
      {items.map((item, i) => (
        <Metric key={item.key} item={item} layout={layout} order={i} flash={i === 0 ? flash : undefined} />
      ))}
    </Animated.View>
  );
}

function Metric({
  item: it,
  layout,
  order,
  flash,
}: {
  item: LegendItem;
  layout: LegendLayout;
  order: number;
  flash?: SharedValue<number>;
}) {
  const Container = it.onPress ? Pressable : View;
  const amount = formatMoney(it.minor);
  const tone = homeTones[it.key];
  const row = layout === 'row';
  const lines = layout === 'lines';
  const base = [
    legendStyles.metric,
    row && legendStyles.metricRow,
    it.selected && { backgroundColor: theme.colors.home.selected },
  ];
  const label = (
    <Text style={[legendStyles.label, it.selected && legendStyles.labelOn]} numberOfLines={1}>
      {it.label}
    </Text>
  );
  const figure = (
    <RunningAmount
      minor={it.minor}
      style={[legendStyles.amount, lines && legendStyles.amountLine]}
      numberOfLines={lines ? undefined : 1}
      adjustsFontSizeToFit={!lines}
      minimumFontScale={0.7}
    />
  );
  return (
    <Container
      onPress={it.onPress}
      accessibilityRole={it.onPress ? 'button' : undefined}
      accessibilityState={it.onPress ? { expanded: it.expanded, selected: it.selected } : undefined}
      accessibilityHint={it.onPress ? it.hint : undefined}
      accessible
      accessibilityLabel={it.share ? `${it.label}, ${amount}, ${it.share}` : `${it.label}, ${amount}`}
      style={
        it.onPress
          ? ({ pressed }) => [...base, pressed && { backgroundColor: theme.colors.home.pressed }]
          : base
      }
    >
      {flash && <Flash value={flash} />}
      <View style={legendStyles.head}>
        <Sign kind={it.key} small={row} order={order} />
        {lines ? (
          <View style={legendStyles.line}>
            {label}
            {figure}
          </View>
        ) : row ? (
          <View style={legendStyles.copy}>{label}</View>
        ) : (
          <View style={legendStyles.copy}>
            {label}
            {figure}
          </View>
        )}
      </View>
      {row && figure}
      {it.fraction != null && (
        <ShareBar id={it.key} fraction={it.fraction} color={tone.bar} start={520 + order * 110} />
      )}
    </Container>
  );
}

function Sign({ kind, small, order }: { kind: LegendKey; small: boolean; order: number }) {
  const clock = useOpening();
  const tone = homeTones[kind];
  const side = small ? 22 : 30;
  const land = useAnimatedStyle(() => {
    const t = Math.min(1, Math.max(0, (clock.value - 420 - order * 110) / 460));
    return { transform: [{ scale: clock.value >= OPENING_MS ? 1 : Math.max(0, pop(t)) }] };
  });
  const glyph = small ? 12 : 16;
  return (
    <Animated.View
      style={[
        legendStyles.sign,
        { width: side, height: side, borderRadius: small ? 8 : 10, backgroundColor: tone.fill },
        land,
      ]}
    >
      {kind === 'saved' ? (
        <MaterialCommunityIcons name="piggy-bank" size={glyph + 1} color={tone.ink} />
      ) : (
        <Feather name={kind === 'spent' ? 'arrow-up-right' : 'calendar'} size={glyph} color={tone.ink} />
      )}
    </Animated.View>
  );
}

/** A share as a bar: it fills as Home opens and glides to a new share. Decorative, the label says the percentage. */
function ShareBar({
  id,
  fraction,
  color,
  start,
}: {
  id: string;
  fraction: number;
  color: string;
  start: number;
}) {
  const clock = useOpening();
  const value = useDrawnValue(`home-share:${id}`, Math.min(1, Math.max(0, fraction)), GLIDE_MS);
  // The fill keeps its round ends: it slides in from the left under the track's own edge instead of being stretched.
  const slide = useAnimatedStyle(() => ({
    transform: [{ translateX: `${(value.value * openingPart(clock.value, start, 800) - 1) * 100}%` }],
  }));
  return (
    <View style={[legendStyles.track, { backgroundColor: homeTones.bar }]}>
      <Animated.View style={[legendStyles.fill, { backgroundColor: color }, slide]} />
    </View>
  );
}

function Flash({ value }: { value: SharedValue<number> }) {
  const style = useAnimatedStyle(() => ({ opacity: value.value }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        { borderRadius: 10, backgroundColor: theme.colors.home.selected },
        style,
      ]}
    />
  );
}

// Drawn at the design's own measures, not through the app's density scale.
export const legendStyles = themedValue(() =>
  StyleSheet.create({
    card: {
      padding: 4,
      borderRadius: 14,
      backgroundColor: theme.colors.home.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      ...theme.shadow.card,
    },
    under: { alignSelf: 'stretch' },
    metric: {
      minHeight: 52,
      justifyContent: 'center',
      paddingHorizontal: 8,
      paddingVertical: 4,
      gap: 5,
      borderRadius: 10,
    },
    metricRow: { flex: 1, minWidth: 0, gap: 3, paddingVertical: 6 },
    head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    copy: { flex: 1, minWidth: 0 },
    line: {
      flex: 1,
      minWidth: 0,
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      columnGap: 8,
    },
    sign: { alignItems: 'center', justifyContent: 'center' },
    label: {
      flexShrink: 1,
      fontFamily: theme.font.bodyMedium,
      fontSize: 12,
      lineHeight: 15,
      color: theme.colors.home.secondaryText,
    },
    labelOn: { color: theme.colors.textPrimary },
    amount: {
      fontFamily: theme.font.bodyBold,
      fontSize: 15,
      lineHeight: 18,
      letterSpacing: -0.1,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    amountLine: { flexShrink: 1, lineHeight: 20, textAlign: 'right' },
    track: { height: 4, borderRadius: 2, overflow: 'hidden' },
    fill: { height: 4, width: '100%', borderRadius: 2 },
  })
);
