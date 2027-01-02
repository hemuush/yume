import { View, Pressable, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { FACT_VALUE, FIGURE_LABEL } from '@/constants/textStyles';
import { withPressed } from '@/lib/pressed';
import { formatMoney } from '@/lib/money';
import { themedStyles } from '@/theme/themedStyles';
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
 * The month's figures, one under another at the right of the headline figure: each a name over its amount. Tapping one
 * opens how the headline adds up. At large text each name and amount share a row under the headline.
 */
export function HeroLegend({ items }: { items: LegendItem[] }) {
  const stacked = useStacked();
  return (
    <View style={stacked && legendStyles.list}>
      {items.map((it) => {
        const Container = it.onPress ? Pressable : View;
        const amount = formatMoney(it.minor);
        const box = [legendStyles.metric, stacked && legendStyles.metricStacked];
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
            <Text style={[legendStyles.label, !stacked && legendStyles.end]}>{it.label}</Text>
            <Text
              style={[legendStyles.amount, stacked ? legendStyles.amountStacked : legendStyles.end]}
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
    list: { rowGap: 8 },
    metric: { minHeight: 44, justifyContent: 'center' },
    metricStacked: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      alignItems: 'center',
      columnGap: 12,
      borderTopWidth: 1,
      borderTopColor: theme.colors.borderSoft,
    },
    label: { ...FIGURE_LABEL, textAlign: 'left' },
    amount: { ...FACT_VALUE, textAlign: 'left' },
    amountStacked: { flexShrink: 1, textAlign: 'right' },
    // In their column the figures line up on the right edge.
    end: { textAlign: 'right' },
  })
);
