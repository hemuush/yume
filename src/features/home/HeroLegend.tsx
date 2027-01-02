import { View, Pressable, StyleSheet } from 'react-native';
import { AccentDot } from '@/components/AccentDot';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { FACT_VALUE, FIGURE_LABEL } from '@/constants/textStyles';
import { withPressed } from '@/lib/pressed';
import { formatMoney } from '@/lib/money';
import { themedStyles } from '@/theme/themedStyles';
import { useStacked } from '@/hooks/useStacked';
import { SIDE_COLUMN } from './MonthDial';

export interface LegendItem {
  key: string;
  label: string;
  minor: number;
  /** The colour of its share on the ring, as a small dot before its name. */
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
 * The month's figures, each with the colour of its share on the ring: a column beside the ring, columns on the tile
 * under it, or one under another, ruled, at large text.
 */
export function HeroLegend({ items, column = false }: { items: LegendItem[]; column?: boolean }) {
  const stacked = useStacked();
  return (
    <View style={[legendStyles.list, stacked && legendStyles.listStacked, column && legendStyles.column]}>
      {items.map((it, i) => {
        const Container = it.onPress ? Pressable : View;
        const amount = formatMoney(it.minor);
        const box = [
          legendStyles.metric,
          column && legendStyles.metricColumn,
          column && it.selected && legendStyles.metricColumnPicked,
          stacked && legendStyles.metricStacked,
          stacked && i > 0 && legendStyles.metricStackedRule,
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
            {/* Always there, so picking a figure moves nothing. */}
            {!stacked && !column && <AccentDot style={!it.selected && legendStyles.dotOff} />}
          </Container>
        );
      })}
    </View>
  );
}

export const legendStyles = themedStyles(() =>
  StyleSheet.create({
    list: { flexDirection: 'row', justifyContent: 'center' },
    column: { flexDirection: 'column', width: SIDE_COLUMN },
    metricColumn: {
      flex: 0,
      alignItems: 'flex-start',
      paddingHorizontal: 10,
      paddingVertical: 9,
      marginLeft: -10,
      borderRadius: theme.radius.lg,
    },
    // The picked figure beside the ring stands on a tile of its own.
    metricColumnPicked: { backgroundColor: theme.colors.surface },
    listStacked: { flexDirection: 'column' },
    metric: {
      flex: 1,
      // Two figures stay as wide as three would be, side by side in the middle.
      maxWidth: 130,
      minWidth: 0,
      minHeight: 48,
      paddingVertical: 2,
      paddingHorizontal: 4,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 3,
    },
    metricStacked: {
      flex: 0,
      maxWidth: '100%',
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      columnGap: 12,
      paddingHorizontal: 0,
    },
    metricStackedRule: {
      borderTopWidth: 1,
      borderTopColor: theme.colors.borderSoft,
    },
    labelLine: { flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: '100%' },
    swatch: { width: 8, height: 8, borderRadius: 4 },
    label: { ...FIGURE_LABEL, flexShrink: 1 },
    labelSelected: { fontFamily: theme.font.bodyBold, color: theme.colors.textPrimary },
    amount: FACT_VALUE,
    amountStacked: { flexShrink: 1, textAlign: 'right' },
    dotOff: { opacity: 0 },
  })
);
