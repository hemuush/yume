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
  /** The colour of its part of the month's bar, as a small dot before its name. */
  color?: string;
  /** "66%", "<1%": its share of what the month had to spend. */
  share?: string;
  onPress?: () => void;
  expanded?: boolean;
  /** What tapping it does, read after its name. */
  hint?: string;
  /** The selected row also supplies the headline figure. */
  selected?: boolean;
}

/**
 * The month's figures in a row under its bar, left-aligned on the page, each with the colour of its part of the bar and,
 * where amounts show, its share of the month under it; one under another, ruled, at large text. The picked one is
 * underlined in its colour.
 */
export function HeroLegend({ items }: { items: LegendItem[] }) {
  const stacked = useStacked();
  return (
    <View style={[legendStyles.list, stacked && legendStyles.listStacked]}>
      {items.map((it, i) => {
        const Container = it.onPress ? Pressable : View;
        const amount = formatMoney(it.minor);
        const box = [
          legendStyles.metric,
          stacked && legendStyles.metricStacked,
          stacked && i > 0 && legendStyles.metricStackedRule,
          // Always drawn, so picking a figure moves nothing.
          !stacked && { borderBottomColor: it.selected ? (it.color ?? theme.colors.link) : 'transparent' },
        ];
        return (
          <Container
            key={it.key}
            onPress={it.onPress}
            accessibilityRole={it.onPress ? 'button' : undefined}
            accessibilityState={it.onPress ? { expanded: it.expanded, selected: it.selected } : undefined}
            accessibilityHint={it.onPress ? it.hint : undefined}
            accessible
            accessibilityLabel={it.share ? `${it.label}, ${amount}, ${it.share}` : `${it.label}, ${amount}`}
            style={it.onPress ? withPressed(box) : box}
          >
            <View style={legendStyles.labelLine}>
              {it.color && <View style={[legendStyles.swatch, { backgroundColor: it.color }]} />}
              <Text style={[legendStyles.label, it.selected && legendStyles.labelSelected]}>{it.label}</Text>
            </View>
            <Text
              style={[legendStyles.amount, stacked && legendStyles.amountStacked]}
              numberOfLines={stacked ? undefined : 1}
              adjustsFontSizeToFit={!stacked}
              minimumFontScale={0.6}
            >
              {amount}
            </Text>
            {it.share && !stacked && (
              <Text style={legendStyles.share} accessibilityElementsHidden importantForAccessibility="no">
                {`${it.share} of the month`}
              </Text>
            )}
          </Container>
        );
      })}
    </View>
  );
}

export const legendStyles = themedStyles(() =>
  StyleSheet.create({
    list: { flexDirection: 'row', columnGap: 8 },
    listStacked: { flexDirection: 'column' },
    metric: {
      flex: 1,
      minWidth: 0,
      minHeight: 48,
      paddingTop: 6,
      paddingBottom: 8,
      alignItems: 'flex-start',
      justifyContent: 'center',
      gap: 3,
      borderBottomWidth: 2,
    },
    metricStacked: {
      flex: 0,
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      alignItems: 'center',
      columnGap: 12,
      borderBottomWidth: 0,
    },
    metricStackedRule: {
      borderTopWidth: 1,
      borderTopColor: theme.colors.borderSoft,
    },
    labelLine: { flexDirection: 'row', alignItems: 'center', gap: 7, maxWidth: '100%' },
    swatch: { width: 9, height: 9, borderRadius: 4.5 },
    label: { ...FIGURE_LABEL, textAlign: 'left', flexShrink: 1 },
    labelSelected: { fontFamily: theme.font.bodyBold, color: theme.colors.textPrimary },
    amount: { ...FACT_VALUE, textAlign: 'left' },
    amountStacked: { flexShrink: 1, textAlign: 'right' },
    share: {
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 16,
      color: theme.colors.textMuted,
      fontVariant: ['tabular-nums'],
    },
  })
);
