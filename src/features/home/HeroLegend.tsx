import { View, Pressable, StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import { withPressed } from '@/lib/pressed';
import { themedValue } from '@/theme/themedStyles';
import { openingPart, useOpening } from './homeOpening';
import { RunningAmount } from './RunningAmount';

export type LegendKey = 'spent' | 'saved' | 'due';

export interface LegendItem {
  key: LegendKey;
  label: string;
  minor: number;
  /** "66%", "<1%": its share of what the month had to spend, said to a screen reader. */
  share?: string;
  onPress?: () => void;
  expanded?: boolean;
  /** What tapping it does, read after its name. */
  hint?: string;
  /** The selected figure is explained under the ring. */
  selected?: boolean;
}

/** Where the figures stand: `beside` the ring, in a `row` under it, or as full-width `lines` on a narrow phone or at large text. */
export type LegendLayout = 'beside' | 'row' | 'lines';

/** What went out, what was put aside and what is still to pay: plain figures on the page, with nothing round them. */
export function HeroLegend({
  items,
  layout,
  width,
  flash,
}: {
  items: LegendItem[];
  layout: LegendLayout;
  /** The room beside the ring. */
  width?: number;
  /** Lights the Spent figure for a moment after an entry is added. */
  flash?: SharedValue<number>;
}) {
  return (
    <View style={[styles[layout], layout === 'beside' && { width }]}>
      {items.map((item, i) => (
        <Metric key={item.key} item={item} layout={layout} order={i} flash={i === 0 ? flash : undefined} />
      ))}
    </View>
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
  const clock = useOpening();
  const arrive = useAnimatedStyle(() => {
    const t = openingPart(clock.value, 420 + order * 80, 480);
    return { opacity: t, transform: [{ translateX: (1 - t) * 18 }] };
  });
  const Container = it.onPress ? Pressable : View;
  const amount = formatMoney(it.minor);
  const lines = layout === 'lines';
  const row = layout === 'row';
  const base = [styles.metric, row && styles.metricRow, lines && styles.metricLine];
  return (
    <Animated.View style={[row && styles.column, arrive]}>
      <Container
        onPress={it.onPress}
        accessibilityRole={it.onPress ? 'button' : undefined}
        accessibilityState={it.onPress ? { expanded: it.expanded, selected: it.selected } : undefined}
        accessibilityHint={it.onPress ? it.hint : undefined}
        accessible
        accessibilityLabel={it.share ? `${it.label}, ${amount}, ${it.share}` : `${it.label}, ${amount}`}
        style={it.onPress ? withPressed(base) : base}
      >
        {flash && <Flash value={flash} />}
        <Text style={[styles.label, it.selected && styles.labelOn]} numberOfLines={lines ? undefined : 1}>
          {it.label}
        </Text>
        <RunningAmount
          minor={it.minor}
          style={styles.amount}
          numberOfLines={lines ? undefined : 1}
          adjustsFontSizeToFit={!lines}
          minimumFontScale={0.7}
        />
      </Container>
    </Animated.View>
  );
}

function Flash({ value }: { value: SharedValue<number> }) {
  const style = useAnimatedStyle(() => ({ opacity: value.value }));
  return <Animated.View pointerEvents="none" style={[styles.flash, style]} />;
}

// Drawn at the design's own measures, not through the app's density scale.
const styles = themedValue(() =>
  StyleSheet.create({
    beside: { gap: 10 },
    row: { flexDirection: 'row', alignSelf: 'stretch' },
    lines: { alignSelf: 'stretch' },
    column: { flex: 1, minWidth: 0 },
    metric: { minHeight: 44, justifyContent: 'center', gap: 1 },
    metricRow: { alignItems: 'center' },
    metricLine: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      columnGap: 8,
    },
    label: {
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 16,
      color: theme.colors.textSecondary,
    },
    labelOn: { fontFamily: theme.font.bodyMedium, color: theme.colors.textPrimary },
    amount: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 17,
      lineHeight: 22,
      color: theme.colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    flash: {
      position: 'absolute',
      top: 0,
      bottom: 0,
      left: -8,
      right: 0,
      borderRadius: 10,
      backgroundColor: theme.colors.home.selected,
    },
  })
);
