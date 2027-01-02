import { View, Pressable, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { FACT_LABEL, FACT_VALUE } from '@/constants/textStyles';
import { withPressed } from '@/lib/pressed';
import { formatMoney } from '@/lib/money';
import { themedStyles } from '@/theme/themedStyles';
import { homeInk } from '@/theme/ink';
import { useStacked } from '@/hooks/useStacked';

export interface LegendItem {
  key: string;
  label: string;
  minor: number;
  /** "66%", "<1%": its share of what the month had to spend, said to a screen reader. */
  share?: string;
  onPress?: () => void;
  expanded?: boolean;
  /** What tapping it does, read after its name. */
  hint?: string;
}

/**
 * The month's figures, a small tile each, stacked at the right of the headline figure: a name over its amount, what is
 * still due on the coral one. Tapping one opens how the headline adds up. At large text each name and amount share a row
 * under the headline.
 */
export function HeroLegend({ items }: { items: LegendItem[] }) {
  const stacked = useStacked();
  return (
    <View style={legendStyles.list}>
      {items.map((it) => {
        const Container = it.onPress ? Pressable : View;
        const amount = formatMoney(it.minor);
        const box = [
          legendStyles.metric,
          it.key === 'due' && legendStyles.due,
          stacked && legendStyles.metricStacked,
        ];
        return (
          <Container
            key={it.key}
            onPress={it.onPress}
            accessibilityRole={it.onPress ? 'button' : undefined}
            accessibilityState={it.onPress ? { expanded: it.expanded } : undefined}
            accessibilityHint={it.onPress ? it.hint : undefined}
            accessible
            accessibilityLabel={it.share ? `${it.label}, ${amount}, ${it.share}` : `${it.label}, ${amount}`}
            style={it.onPress ? withPressed(box) : box}
          >
            <Text style={legendStyles.label}>{it.label}</Text>
            <Text
              style={[legendStyles.amount, stacked && legendStyles.amountStacked]}
              numberOfLines={stacked ? undefined : 1}
              adjustsFontSizeToFit={!stacked}
              minimumFontScale={0.6}
            >
              {amount}
            </Text>
          </Container>
        );
      })}
    </View>
  );
}

export const legendStyles = themedStyles(() =>
  StyleSheet.create({
    // Fills the headline tile's height: the figures share it.
    list: { flexGrow: 1, rowGap: 8 },
    metric: {
      flexGrow: 1,
      minHeight: 44,
      justifyContent: 'center',
      paddingHorizontal: 12,
      paddingVertical: 4,
      borderRadius: theme.radius.lg,
      backgroundColor: `${theme.colors.surface}B8`,
    },
    due: { backgroundColor: `${homeInk.dueTile}E6` },
    metricStacked: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      alignItems: 'center',
      columnGap: 12,
    },
    label: { ...FACT_LABEL, textAlign: 'left' },
    amount: { ...FACT_VALUE, textAlign: 'left' },
    amountStacked: { flexShrink: 1, textAlign: 'right' },
  })
);
